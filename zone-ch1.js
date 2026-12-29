"use strict";
/* v90 第 1 章 石骨迴廊・小主幹（五房）與底層大廳的裂口升降台。
   房：裂口升降台 → 岔路廳（回音門、歇腳間、三關入口）→ 骸骨前廳 → Boss 房。
   三關各自一個檔（zone-stack.js 等），script 要掛在本檔「之前」：房在就接上，不在就是霧牆。
   章末 Boss 的畫面與戰鬥由 boss-nameless.js 處理。 */
(function registerChapterOne(){
  if(typeof Castle==="undefined"||typeof ZONES==="undefined")return;
  const ART="assets/hd90/trunk/";
  const bossOpen=()=>zoneWorld("ch1").solved.includes("nameless")||Castle.stageStatus("無名骸骨","ch1-boss").open;
  /* 紋理鍵照美術工作單。圖沒載到時，升降台、鎖鏈、石牌由下面的 canvas 畫替身。 */
  const TEX={
    /* 升降台和前廳的房寬只有一畫面，寬背景兩側的骨柱會被裁掉，用抽掉中段暗處的窄版 */
    ...Object.fromEntries(["rift","fork","ante","boss"].map(n=>["c1-bg-"+n,ART+"bg-"+n+(n==="rift"||n==="ante"?"-narrow":"")+".webp"])),
    ...Object.fromEntries(["lift","lift-chain","blank-tablet","echo-door","echo-door-on","boss-door"].map(n=>["c1-"+n,ART+n+".webp"])),
    "p93-rest-arch":"assets/hd93/door-rest-arch.webp",
    "c1-stairs-down":"assets/hd84/stairs-down.webp","c1-ladder":"assets/hd84/ladder.webp"
  };
  const canvas=(s,key,w,h,paint)=>{
    if(!s.textures.exists(key)){const t=s.textures.createCanvas(key,w,h);paint(t.getContext(),w,h);t.refresh()}
    return key;
  };
  /* 升降台（170×40）與鎖鏈（40×120）：石骨的顏色，頂面一條亮邊表示站得上去 */
  const liftTex=s=>canvas(s,"c1-lift",340,80,(c,w,h)=>{
    c.fillStyle="#4d5578";c.fillRect(6,10,w-12,h-24);c.fillStyle="#d8def2";c.fillRect(0,0,w,14);c.fillStyle="#8e97bd";c.fillRect(0,14,w,12);
    c.strokeStyle="#20243a";c.lineWidth=5;c.strokeRect(6,10,w-12,h-24);
    c.fillStyle="#c9b47a";for(const x of [26,w-26]){c.beginPath();c.arc(x,44,11,0,7);c.fill()}
    c.strokeStyle="#20243a";c.lineWidth=3;for(let x=58;x<w-50;x+=46){c.beginPath();c.moveTo(x,28);c.lineTo(x+18,h-16);c.stroke()}
  });
  const chainTex=s=>canvas(s,"c1-lift-chain",40,120,(c,w,h)=>{
    c.strokeStyle="#9aa2bf";c.lineWidth=5;
    for(let y=0;y<h;y+=30){c.beginPath();c.ellipse(w/2,y+10,8,13,0,0,7);c.stroke();c.beginPath();c.moveTo(w/2,y+20);c.lineTo(w/2,y+31);c.stroke()}
  });
  const tabletTex=s=>canvas(s,"c1-blank-tablet",120,160,(c,w,h)=>{
    c.fillStyle="#7d84a6";c.beginPath();c.moveTo(8,h);c.lineTo(8,40);c.quadraticCurveTo(w/2,-22,w-8,40);c.lineTo(w-8,h);c.closePath();c.fill();
    c.strokeStyle="#2a2f48";c.lineWidth=6;c.stroke();c.fillStyle="#9aa2c2";c.fillRect(24,46,w-48,h-78);
    c.strokeStyle="#565d7e";c.lineWidth=3;c.beginPath();c.moveTo(34,h-44);c.lineTo(52,h-66);c.lineTo(48,h-84);c.stroke();
  });

  /* 地板上的裂口：small＝只有幾道縫和一個井口；大＝打贏迷途信使後整片裂開 */
  function drawRift(s,x,big){
    const g=s.add.graphics().setDepth(3.3),B=GROUND_Y,half=big?128:98;
    const edge=[[-half,0],[-half*.8,18],[-half*.86,34],[-half*.55,48],[-half*.3,70],[half*.2,70],[half*.5,52],[half*.82,40],[half*.74,20],[half,0]];
    g.fillStyle(0x07060f,.96).fillPoints(edge.map(([dx,dy])=>({x:x+dx,y:B+dy})),true);
    g.lineStyle(3,0x8c93b8,.8);
    for(const sign of [-1,1])for(const [from,a,b] of big?[[half,36,6],[half*.9,26,22],[half*.6,52,40]]:[[half,22,5]]){
      g.beginPath();g.moveTo(x+sign*from,B+1);g.lineTo(x+sign*(from+a*.5),B+b+4);g.lineTo(x+sign*(from+a),B+b);g.strokePath();
    }
    if(big)for(const [dx,w,h] of [[-half-16,28,16],[-half-40,16,10],[half+20,30,18],[half+44,14,9]]){
      g.fillStyle(0x6b7294,1).fillTriangle(x+dx-w/2,B+4,x+dx+w/2,B+4,x+dx+w*.1,B-h);
      g.lineStyle(2,0x23273f,1).strokeTriangle(x+dx-w/2,B+4,x+dx+w/2,B+4,x+dx+w*.1,B-h);
    }
    return g;
  }

  Object.assign(ZONE_PARTS,{
    /* 底層大廳的裂口。打贏迷途信使後第一次回來，演一次地板裂開（記在主幹存檔，只演一次） */
    c1rift(room,d){
      const s=room.s,fallen=()=>S.boss<=0,seen=()=>zoneWorld("trunk").solved.includes("ch1-crack");
      let big=fallen()&&seen(),g=drawRift(s,d.x,big);
      if(fallen()&&!big){
        AudioSfx.prepare(S.job,["stone-put-lg"]);
        room.later(700,()=>{
          if(room.busy||room.phase!=="explore")return; /* 正在講話或切房：下次回大廳再演 */
          room.cutscene(1700,()=>room.say0("地板裂開了！底下還有一層，搭升降台下去看看。"));
          const burst=(ms,dx)=>room.later(ms,()=>{s.fxDust(d.x+dx,GROUND_Y+4,2,.9);s.fxShake(220,.008);playSfx("boss-heavy")});
          burst(120,-90);burst(560,110);
          room.later(980,()=>{
            g.destroy();g=drawRift(s,d.x,true);s.fxShake(520,.012);zoneSfx("stone-put-lg",.7);playSfx("crash");
            for(const dx of [-170,-80,0,80,170])s.fxDust(d.x+dx,GROUND_Y+2,2.2,.85);
            const w=zoneWorld("trunk");if(!w.solved.includes("ch1-crack"))w.solved.push("ch1-crack");save();
          });
        });
      }
      return {};
    },
    /* 無字石牌：看得到、摸得到，上面什麼都沒有 */
    c1tablet(room,d){
      const s=room.s;softShadow(s,d.x,d.base+4,64,12,.55);
      s.add.image(d.x,d.base+6,tabletTex(s)).setOrigin(.5,1).setDisplaySize(d.w||60,d.h||80).setDepth(3.4).setAngle(d.tilt||0);
      return d.say?{r:44,mark:()=>"seen",use:()=>room.say0(d.say)}:{};
    }
  });

  const room=(name,node,o)=>({name,node,width:1170,ledge:"stone",bgm:"crypt",gaps:[],platforms:[],hints:[],things:[],...o});
  /* 三關的接口：房在（該關的 script 已載入）就接通，否則霧牆 */
  const WINGS={
    stack:{zone:"ch1-stack",label:"疊石庭",first:"stack-1",last:"stack-8",op:{id:"to-stack",dir:"left",at:"to-fork"}},
    frames:{zone:"ch1-frames",label:"懸門畫廊",first:"frames-1",last:"frames-8",op:{id:"to-frames",dir:"right",at:"to-fork"}},
    giant:{zone:"ch1-giant",label:"石巨人之廳",first:"giant-1",last:"giant-8",op:{id:"to-giant",dir:"down",at:"to-fork",pass:"ride",stopOnly:true,x:1560,w:150,land:[1440,GROUND_Y]}}
  };
  const built=w=>!!ZONES.rooms[w.first];
  const wingOps=Object.values(WINGS).map(w=>built(w)?{...w.op,to:w.first}:{id:w.op.id,dir:w.op.dir,kind:w.op.kind,x:w.op.x,y:w.op.y,w:w.op.w,zone:w.zone,label:w.label,needMsg:w.label+"還在整修，之後才會開放。"});
  /* 各關末端打通的捷徑：岔路廳這頭的梯子放下來，按上直接回到那一關深處 */
  const shortAt={stack:170};
  const shorts=Object.entries(WINGS).filter(([k,w])=>built(w)&&k!=="frames"&&k!=="giant").map(([k,w])=>({type:"shortcut",id:"short-"+k,x:shortAt[k],tex:"c1-ladder",h:240,w:60,base:250,dy:0,labelY:276,
    zone:w.zone,flag:"trunk",above:90,label:w.label+"捷徑",msg:"梯子收在上面，要從那一關裡放下來。",to:w.last,toAt:"short-fork"}));

  const FORK_W=2000; /* 岔路廳：左半往上與高井，右半三台升降籠；直走、狼衝都不會掉下去 */
  Object.assign(ZONES.rooms,{
    "ch1-lift":room("裂口升降台","ch1-lift",{bg:"c1-bg-rift",
      entry:"up",alias:{stairs:"to-fork"},
      goal:"目標：從石板缺口下到岔路廳",intro:"地板下面是一座石骨砌的城。兩座升降籠通往大廳和東翼。",
      things:[
        {type:"c1tablet",id:"tablet",x:650,tilt:-6,say:"一塊石牌，上面一個字也沒有。"},
        {type:"candle",id:"a",x:180},{type:"candle",id:"b",x:710}]}),
    "ch1-fork":room("岔路廳","ch1-fork",{bg:"c1-bg-fork",width:FORK_W,smallMap:true,echoArt:["c1-echo-door","c1-echo-door-on"],
      alias:{"stairs-up":"to-lift","stairs-ante":"to-ante","stairs-giant":"to-giant"},
      steps:[
        {x1:570,x2:750,top:360,mat:"bone"},
        {x1:790,x2:950,top:250,mat:"bone"},
        {x1:620,x2:810,top:140,mat:"bone"},
        {x1:755,x2:935,top:360,mat:"bone"},
        {x1:1085,x2:1265,top:360,mat:"bone"}
      ],
      goal:"目標：選一條路往裡走",intro:"骨石台往上通到升降台，突起的石槽往下是骸骨前廳。右邊還有往石巨人之廳的升降籠。",
      things:[
        {type:"door",id:"to-rest",x:310,to:"ch1-rest",label:"歇腳間",tex:"p93-rest-arch",h:240},
        {type:"echo",id:"echo",x:550},
        ...shorts,
        {type:"candle",id:"a",x:430},{type:"candle",id:"b",x:890},{type:"candle",id:"c",x:1455},{type:"candle",id:"d",x:1690}]}),
    /* 歇腳間沿用全城共用的月光泉畫面；這裡只記「從哪扇門進來、出去回哪」 */
    "ch1-rest":room("歇腳間","ch1-rest",{restBack:{zone:"ch1-fork",at:"to-rest",room:"ch1-rest"},goal:"目標：在月光泉歇一會"}),
    "ch1-ante":room("骸骨前廳","ch1-ante",{bg:"c1-bg-ante",smallMap:true,
      entry:"to-fork",alias:{stairs:"to-fork"},
      steps:[
        {x1:60,x2:235,top:360,mat:"bone"},
        {x1:175,x2:355,top:250,mat:"bone"},
        {x1:70,x2:250,top:140,mat:"bone"}
      ],
      goal:"目標：看看最裡面那扇門",intro:"滿地都是沒有字的石牌。",
      things:[
        {type:"c1tablet",id:"t1",x:390,tilt:-9,say:"石牌是空的。也許本來刻著名字。"},
        {type:"c1tablet",id:"t2",x:520,h:64,w:52,tilt:12},
        {type:"c1tablet",id:"t3",x:700,h:92,w:66,tilt:4},
        {type:"door",id:"to-boss",x:940,to:"ch1-boss",at:"from-ante",label:"骸骨之間",tex:"c1-boss-door",h:220,
          ready:bossOpen,readyMsg:"老師還沒開放這場考驗。"},
        {type:"candle",id:"a",x:300},{type:"candle",id:"b",x:810}]}),
    "ch1-boss":room("骸骨之間","ch1-boss",{bg:"c1-bg-boss",arena:true,carry:true,safe:true,entry:"from-ante",exit:150,
      make:s=>new NamelessBoss(s,ZONES.rooms["ch1-boss"]),
      nameless:{
        available:bossOpen,
        hasGiant:()=>zoneWorld("ch1-giant").solved.includes("giant-guard"),
        onWin:result=>{if(typeof ch1NamelessWon==="function")ch1NamelessWon(result)}
      },
      things:[{type:"door",id:"from-ante",x:150,to:"ch1-ante",at:"to-boss",label:"回前廳",tex:"c1-boss-door",h:220}]})
  });

  Castle.registerZone("ch1",{
    name:"石骨迴廊",prefix:"石骨迴廊",chapter:"ch1",stageId:"ch1",gateKey:"石骨迴廊",legacyDefaultOpen:false,built:true,
    start:"ch1-lift",bgm:"crypt",textures:TEX,
    restRooms:["ch1-rest"],echoes:["echo-ch1"],solved:["nameless"],
    map:{"ch1-lift":[1,0],"ch1-fork":[1,1],"ch1-rest":[0,2],"ch1-ante":[1,2],"ch1-boss":[1,3]},
    links:[["ch1-lift","ch1-fork"],["ch1-fork","ch1-rest"],["ch1-fork","ch1-ante"],["ch1-ante","ch1-boss"]],
    names:{"ch1-lift":"升降台","ch1-fork":"岔路廳","ch1-rest":"歇腳間","ch1-ante":"前廳","ch1-boss":"骸骨之間"},
    /* 四欄（三關＋Boss）開了任何一欄，小主幹就進得去 */
    extra:{anyOf:Object.entries(typeof GATE_OPTIONAL!=="undefined"?GATE_OPTIONAL:{})},
    rooms:{
      "ch1-lift":{name:"裂口升降台",kind:"trunk",grid:{x:1,y:7,w:1,h:1},bg:"c1-bg-rift",ledge:"stone",bgm:"crypt"},
      "ch1-fork":{name:"岔路廳",kind:"trunk",grid:{x:0,y:8,w:3,h:1},bg:"c1-bg-fork",ledge:"stone",bgm:"crypt",width:FORK_W,echoId:"echo-ch1"},
      "ch1-rest":{name:"歇腳間",kind:"rest",grid:{x:0,y:9,w:1,h:1},restId:"ch1-rest-spring"},
      "ch1-ante":{name:"骸骨前廳",kind:"trunk",grid:{x:1,y:9,w:1,h:1},bg:"c1-bg-ante",ledge:"stone",bgm:"crypt"},
      "ch1-boss":{name:"骸骨之間",kind:"boss",grid:{x:1,y:10,w:1,h:1},bg:"c1-bg-boss",ledge:"stone",bgm:"crypt"}
    },
    openings:{
      "ch1-lift":[
        {id:"from-east",dir:"up",to:"trunk-east",at:"to-ch1",pass:"ride",stopOnly:true,x:1010,w:100,land:[1125,GROUND_Y]},
        {id:"up",dir:"up",to:"trunk-hall",at:"to-lift",pass:"ride",x:390,land:[540,GROUND_Y]},
        {id:"to-fork",dir:"down",to:"ch1-fork",at:"to-lift",pass:"hole",x:850,land:[715,GROUND_Y],light:0x8ca7c5}
      ],
      "ch1-fork":[
        {id:"to-lift",dir:"up",to:"ch1-lift",at:"to-fork",pass:"hole",x:770,land:[680,GROUND_Y],light:0xb1bfd0},
        {id:"to-rest",dir:"down",to:"ch1-rest",at:"exit",kind:"door"},
        {id:"to-ante",dir:"down",to:"ch1-ante",at:"to-fork",pass:"hole",shaft:true,x:1010,y:360,land:[885,360],light:0x8ca7c5},
        ...(built(WINGS.giant)?[{id:"short-giant",dir:"up",to:"giant-8",at:"short-fork",pass:"ride",stopOnly:true,x:1345,w:100,land:[1440,GROUND_Y],
          ready:()=>{const w=zoneWorld("ch1-giant");return w.short.includes("trunk")||w.solved.includes("giant-8")},
          needMsg:"這台升降籠要從石巨人之廳那一邊放下來。"}]:[]),
        ...(built(WINGS.frames)?[{id:"short-frames",dir:"up",to:"frames-8",at:"short-fork",pass:"ride",stopOnly:true,x:1800,w:100,land:[1710,GROUND_Y],
          ready:()=>{const w=zoneWorld("ch1-frames");return w.short.includes("trunk")||w.solved.includes("trunk")||w.solved.includes("frames-8")},
          needMsg:"這台升降籠要從懸門畫廊那一邊放下來。"}]:[]),
        ...wingOps
      ],
      "ch1-rest":[{id:"exit",dir:"up",to:"ch1-fork",at:"to-rest",kind:"door"}],
      "ch1-ante":[
        {id:"to-fork",dir:"up",to:"ch1-fork",at:"to-ante",pass:"hole",x:170,land:[290,GROUND_Y],light:0xb1bfd0},
        {id:"to-boss",dir:"down",to:"ch1-boss",at:"from-ante",kind:"door",ready:bossOpen,needMsg:"老師還沒開放這場考驗。"}
      ],
      "ch1-boss":[{id:"from-ante",dir:"up",to:"ch1-ante",at:"to-boss",kind:"door"}]
    }
  });
})();
