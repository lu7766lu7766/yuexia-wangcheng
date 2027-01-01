"use strict";
/* v90 第 1 章 石骨迴廊・小主幹（五房）與底層大廳的裂口升降台。
   房：裂口升降台 → 岔路廳（歇腳間、三關入口）→ 骸骨前廳 → Boss 房。
   三關各自一個檔（zone-stack.js 等），script 要掛在本檔「之前」：房在就接上，不在就是霧牆。
   章末 Boss 的畫面與戰鬥由 boss-nameless.js 處理。 */
(function registerChapterOne(){
  if(typeof Castle==="undefined"||typeof ZONES==="undefined")return;
  const ART="assets/hd90/trunk/";
  const bossOpen=()=>!!zonePeek("ch1")?.solved?.includes("nameless")||Castle.stageStatus("無名骸骨","ch1-boss").open;
  /* 紋理鍵照美術工作單。圖沒載到時，升降台、鎖鏈、石牌由下面的 canvas 畫替身。 */
  const TEX={
    /* 升降台和前廳的房寬只有一畫面，寬背景兩側的骨柱會被裁掉，用抽掉中段暗處的窄版 */
    ...Object.fromEntries(["rift","fork","ante","boss"].map(n=>["c1-bg-"+n,ART+"bg-"+n+(n==="rift"||n==="ante"?"-narrow":"")+".webp"])),
    ...Object.fromEntries(["lift","lift-chain","blank-tablet","boss-door"].map(n=>["c1-"+n,ART+n+".webp"]))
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

  /* 井口兩側的裂縫（洞本身由 passage-build.js 畫）：small＝兩道細縫；大＝打贏迷途信使後整片裂開，邊上堆著碎石 */
  function drawRift(s,x,big){
    const g=s.add.graphics().setDepth(2.6),B=GROUND_Y,half=PASSAGE.width/2;
    const cracks=big?[[[0,8],[18,15],[30,11],[52,22],[70,19]],[[0,30],[14,38],[34,35],[46,50]],[[30,11],[40,3]]]:[[[0,10],[14,16],[26,12]]];
    for(const [w,c,a,dy] of [[4,0x05060c,.9,0],[1.2,0xa9b3d2,.45,2.4]]){
      g.lineStyle(w,c,a);
      for(const sign of [-1,1])for(const line of cracks){
        g.beginPath();line.forEach(([dx,y],i)=>g[i?"lineTo":"moveTo"](x+sign*(half+dx),B+y+dy));g.strokePath();
      }
    }
    if(big)for(const [dx,w,h] of [[-half-22,26,13],[-half-44,15,8],[half+26,28,15],[half+50,14,8]]){ /* 碎石：左上受光、右邊背光 */
      const L=x+dx-w/2,R=x+dx+w/2,T=B+3-h,m=x+dx-w*.1;
      g.fillStyle(0x2c3347,1).fillPoints([{x:L,y:B+3},{x:L+w*.12,y:T+h*.4},{x:m,y:T},{x:R-w*.18,y:T+h*.25},{x:R,y:B+3}],true);
      g.fillStyle(0x5d6a86,1).fillPoints([{x:L+w*.12,y:T+h*.4},{x:m,y:T},{x:R-w*.18,y:T+h*.25},{x:x+dx,y:T+h*.55}],true);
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
    giant:{zone:"ch1-giant",label:"石巨人之廳",first:"giant-1",last:"giant-8",op:{id:"to-giant",dir:"down",at:"to-fork",pass:"hole",x:1560,w:150,land:[1400,GROUND_Y]}}
  };
  const built=w=>!!ZONES.rooms[w.first];
  const wingOps=Object.values(WINGS).map(w=>built(w)?{...w.op,to:w.first}:{id:w.op.id,dir:w.op.dir,kind:w.op.kind,x:w.op.x,y:w.op.y,w:w.op.w,zone:w.zone,label:w.label,needMsg:w.label+"還在整修，之後才會開放。"});

  const FORK_W=2000; /* 岔路廳：左半往上與高井，右半往石巨人之廳 */
  Object.assign(ZONES.rooms,{
    "ch1-lift":room("裂口升降台","ch1-lift",{bg:"c1-bg-rift",
      entry:"up",alias:{stairs:"to-fork","from-east":"up"},
      goal:"目標：從石板缺口下到岔路廳",intro:"地板下面是一座石骨砌的城。升降籠通回大廳，地板的缺口往下走。",
      things:[
        {type:"c1tablet",id:"tablet",x:650,tilt:-6,say:"一塊石牌，上面一個字也沒有。"},
        {type:"candle",id:"a",x:180},{type:"candle",id:"b",x:710}]}),
    "ch1-fork":room("岔路廳","ch1-fork",{bg:"c1-bg-fork",width:FORK_W,smallMap:true,
      alias:{"stairs-up":"to-lift","stairs-ante":"to-ante","stairs-giant":"to-giant","short-stack":"to-stack","short-giant":"to-giant","short-frames":"to-frames"},
      steps:[
        {x1:570,x2:750,top:360,mat:"bone"},
        {x1:790,x2:950,top:250,mat:"bone"},
        {x1:620,x2:810,top:140,mat:"bone"},
        {x1:755,x2:935,top:360,mat:"bone"},
        {x1:1085,x2:1265,top:360,mat:"bone"}
      ],
      goal:"目標：選一條路往裡走",intro:"骨石台往上通到升降台，突起的石槽往下是骸骨前廳。左邊的缺口是歇腳間，右邊的缺口是石巨人之廳。",
      things:[
        {type:"rest-mark",id:"rest-mark",x:430},
        {type:"candle",id:"a",x:300},{type:"candle",id:"b",x:890},{type:"candle",id:"c",x:1455},{type:"candle",id:"d",x:1690}]}),
    "ch1-rest":{...springRoom({restBack:{zone:"ch1-fork",at:"to-rest",room:"ch1-rest"},bgm:"crypt",steps:SPRING_STEPS.map(p=>({...p,mat:"bone"}))}),node:"ch1-rest"},
    "ch1-ante":room("骸骨前廳","ch1-ante",{bg:"c1-bg-ante",smallMap:true,
      entry:"to-fork",alias:{stairs:"to-fork"},
      steps:[
        {x1:175,x2:355,top:360,mat:"bone"},
        {x1:60,x2:235,top:250,mat:"bone"},
        {x1:170,x2:350,top:140,mat:"bone"} /* 頂口避開左上角的血條 */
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
      "ch1-fork":{name:"岔路廳",kind:"trunk",grid:{x:0,y:8,w:3,h:1},bg:"c1-bg-fork",ledge:"stone",bgm:"crypt",width:FORK_W},
      "ch1-rest":{name:"歇腳間",kind:"rest",grid:{x:0,y:9,w:1,h:1},bg:"rest-bg-room",ledge:"stone",restId:"ch1-rest-spring"},
      "ch1-ante":{name:"骸骨前廳",kind:"trunk",grid:{x:1,y:9,w:1,h:1},bg:"c1-bg-ante",ledge:"stone",bgm:"crypt"},
      "ch1-boss":{name:"骸骨之間",kind:"boss",grid:{x:1,y:10,w:1,h:1},bg:"c1-bg-boss",ledge:"stone",bgm:"crypt"}
    },
    openings:{
      "ch1-lift":[
        {id:"up",dir:"up",to:"trunk-hall",at:"to-lift",pass:"ride",stopOnly:true,deep:true,x:390,land:[540,GROUND_Y]},
        {id:"to-fork",dir:"down",to:"ch1-fork",at:"to-lift",pass:"hole",x:850,land:[715,GROUND_Y],light:0x8ca7c5}
      ],
      "ch1-fork":[
        {id:"to-lift",dir:"up",to:"ch1-lift",at:"to-fork",pass:"hole",x:770,land:[680,GROUND_Y],light:0xb1bfd0},
        {id:"to-rest",dir:"down",to:"ch1-rest",at:"exit",pass:"hole",x:430,land:[560,GROUND_Y]},
        {id:"to-ante",dir:"down",to:"ch1-ante",at:"to-fork",pass:"hole",shaft:true,x:1010,y:360,land:[885,360],light:0x8ca7c5},
        ...wingOps
      ],
      "ch1-rest":[
        {id:"exit",dir:"up",to:"ch1-fork",at:"to-rest",pass:"hole",x:285,land:[420,GROUND_Y],light:0xb1bfd0},
        ...(built(WINGS.stack)?[{id:"short-stack",dir:"down",to:"stack-8",at:"short-fork",pass:"hole",x:980,land:[860,GROUND_Y], /* v95 疊石庭的捷徑：打贏守衛才通 */
          ready:()=>zoneShortOpen("ch1-stack","stack-guard"),needMsg:"鐵柵鎖著。要打贏疊石庭的守衛才打得開。"}]:[])
      ],
      "ch1-ante":[
        {id:"to-fork",dir:"up",to:"ch1-fork",at:"to-ante",pass:"hole",x:285,land:[290,GROUND_Y],light:0xb1bfd0},
        {id:"to-boss",dir:"down",to:"ch1-boss",at:"from-ante",kind:"door",ready:bossOpen,needMsg:"老師還沒開放這場考驗。"}
      ],
      "ch1-boss":[{id:"from-ante",dir:"up",to:"ch1-ante",at:"to-boss",kind:"door"}]
    }
  });
})();
