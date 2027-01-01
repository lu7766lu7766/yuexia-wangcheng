/* 城門・鐘樓三房與大鐘機房：吊鐘、鐵鍊、齒輪的機關與房間資料。 */
"use strict";

/* ===== 鐘樓：升降台與時間 =====
   敲鐘以後平台只動一陣子，鐘上的光圈就是剩下的時間；趕不上兩次自動延長，三次以後可以翻沙漏不倒數。 */
const zoneBellSecs=room=>room.free?null:room.fails>=2?16:12;
/* 這塊平台是不是「還沒升到頂就踩上去、搭著上來」的：直接二段跳到頂上那塊不算；在台上跳一下還算，落到別的地方就歸零 */
function zoneAboard(room,L,rider,key){
  const b=room.s.hero.body,m=room.memo;
  if(rider===L){if(L.ledge.top>=L.high+30)m[key]=true}
  else if(b.blocked.down)m[key]=false;
}
const BELFRY_MEET=45; /* 鐘樓二「碰頭附近」的高度容許值 */
function zoneLate(room,key,part){ /* 這樣東西的倒數又走完一次（沒趕上） */
  if(part.expired===(room.memo[key]||0))return false;room.memo[key]=part.expired;return true;
}
function zoneFail(room){
  room.fails++;room.logOf(room.data.solve).tries++;
  if(room.fails===2)room.say0("守門人把鐘擺調鬆了：接下來的時間會長一點。");
  else if(room.fails===3)room.say0("守門人把沙漏放在旁邊了：翻過來，鐘就不倒數。");
}

Object.assign(ZONE_PARTS,{
  /* 吊鐘：敲或按上。watch＝鐘上的光圈跟著哪一樣東西倒數 */
  bell(room,d){
    const s=room.s,B=d.base,cy=B-88,rope=s.add.graphics().setDepth(2.7),ring=s.add.graphics().setDepth(6.75);
    rope.lineStyle(4,0x6b5a3a,1).lineBetween(d.x,0,d.x,B-134);
    const key="z-bell-"+d.art,has=s.textures.exists(key),im=s.add.image(d.x,B-138,has?key:zoneStandIn(s,72,100)).setOrigin(.5,0).setDepth(6.6);
    if(has)im.setScale(100/im.height);
    room.plate(d.x,B-154,d.label);
    let tick=-1,egg=false;
    /* needLit＝旁邊那顆小光石亮著，鐘錘才動得了；兩者用一根光管連著，沒光時整口鐘是灰的 */
    const dark=()=>!!d.needLit&&!room.thing(d.needLit).lit,tube=d.needLit?s.add.graphics().setDepth(6.45):null;
    const t={r:66,y:cy,glowAt:[d.x,cy],box:{left:d.x-38,right:d.x+38,top:B-132,bottom:B-40},
      mark:()=>room.puzzleOpen&&!dark()&&!room.data.dull?.(room,d.id)?"new":"seen",
      use:()=>room.trigger(t),
      act:()=>{
        if(dark()){room.say0("鐘沒有光，敲不響。");playSfx("hit",{light:true});s.tweens.add({targets:im,angle:{from:-3,to:3},duration:60,yoyo:true,onComplete:()=>im.setAngle(0)});return}
        playCue("prop-bell",d.art==="sun"?1:.82);s.fxRing(d.x,cy,0xffe27a,1.1);
        s.tweens.add({targets:im,angle:{from:-11,to:11},duration:110,yoyo:true,repeat:2,onComplete:()=>im.setAngle(0)});
        room.data.ring(room,d.id);
        if(!egg&&room.data.solve&&room.done(room.data.solve)){egg=true;room.say0("守門人："+STORY.eggs.bell)}}, /* v94 彩蛋：解完了還在敲 */
      demo:()=>{ /* 鐘響一下、要動的那塊平台淡淡地走一遍 */
        s.fxRing(d.x,cy,0xffe27a,1.6);const L=room.thing(d.watch);if(!L)return;
        const w=L.ledge.x2-L.ledge.x1||(L.full??140),x=L.ledge.x1;
        const ghost=s.add.rectangle(x,L.demoFrom??L.ledge.top,w,14,0xffe694,.45).setOrigin(0,0).setDepth(8);
        s.tweens.add({targets:ghost,y:L.demoTo??(L.ledge.top===L.low?L.high:L.low),duration:1400,ease:"Sine.InOut",onComplete:()=>ghost.destroy()});
      },
      update:()=>{
        if(tube){const stone=room.thing(d.needLit),lit=stone.lit,a=stone.def.x+22,b=d.x-30;im.setTint(lit?0xffffff:0x6c7290);
          tube.clear().lineStyle(9,0x120a1c,.8).lineBetween(a,cy,b,cy).lineStyle(4,lit?0xcfe8ff:0x4a5070,1).lineBetween(a,cy,b,cy);
          if(lit)tube.fillStyle(0xffffff,.9).fillCircle(a+(b-a)*(room.s.time.now/600%1),cy,3.5)}
        ring.clear();const L=room.thing(d.watch);if(!L||L.left===null||!L.total){tick=-1;return}
        const k=Math.max(0,L.left/L.total),last=L.left<=(d.urgent??3); /* urgent：最後幾秒才變紅急響 */
        ring.lineStyle(7,0x120a1c,.7).beginPath().arc(d.x,cy,58,0,Math.PI*2).strokePath();
        ring.lineStyle(5,last?0xff6b5a:0xffe27a,1).beginPath().arc(d.x,cy,58,-Math.PI/2,-Math.PI/2+Math.PI*2*k).strokePath();
        const beat=Math.floor(L.left*(last?3:1));if(beat!==tick){tick=beat;playCue("ui-click",last?1.9:1.2)}
      }};
    return t;
  },
  /* 伸縮橋：伸出來才踩得到，時間到收回去；站在上面就退回 back */
  span(room,d){
    const s=room.s,full=d.x2-d.x1,ledge={x1:d.x1,x2:d.x1,top:9999,lift:true},ghost=s.add.graphics().setDepth(2.8);
    /* 收起來的樣子：橋板縮在側邊露出一截，下面一道很淡的影子，看得出它會伸出來 */
    for(let i=0;i<4;i++)ghost.fillStyle(0x0a0712,.13-i*.025).fillRect(d.x1,d.top+2+i*7,full,22-i*3);
    const gear=(x,width)=>(s.textures.exists("z-bridge-gear")?s.add.tileSprite(x,d.top-4,width,32,"z-bridge-gear").setTileScale(.5,.5):s.add.rectangle(x,d.top-4,width,22,0xb8892e)).setOrigin(0,0);
    const stub=gear(d.x1-6,46).setDepth(6.1);
    for(const x of [d.x1,d.x2])zoneBracket(s,x,d.top+27);
    const im=gear(d.x1,full).setDepth(6).setVisible(false);
    let w=0;
    const t={ledge,left:null,total:null,on:false,locked:false,expired:0,ticket:0,full,demoFrom:d.top,demoTo:d.top,
      extend:secs=>{if(t.locked)return;t.on=true;t.left=t.total=secs;playCue("door")},
      lock:()=>{t.locked=t.on=true;t.left=null;w=full},
      dirty:()=>t.on&&!t.locked,
      reset:()=>{t.ticket++;if(!t.locked){t.on=false;t.left=null}}, /* ticket：還沒伸出來的那一次一起作廢 */
      solved:flag=>{if(flag===room.data.solve)t.lock()},
      step:dt=>{
        if(t.left!==null&&(t.left-=dt)<=0){
          t.left=null;t.on=false;t.expired++;
          if(room.rider===t){room.place(d.back,d.top);room.say0("橋收回去了！退回中層，再敲一次乙鐘。")}
        }
        w=Phaser.Math.Clamp(w+(t.on?dt:-dt)*560,0,full);ledge.x2=d.x1+w;ledge.top=t.on&&w>6?d.top:9999;
      },
      update:time=>{im.setVisible(w>2).setSize(Math.max(1,w),im.height).setAlpha(t.left!==null&&t.left<3&&Math.sin(time/60)<0?.55:1);if(im.setTileScale)im.tilePositionX=(full-w)*2; /* 花紋跟著前端滑出來 */ghost.setVisible(!t.locked);stub.setVisible(w<full)}};
    room.lifts.push(t);s.ledges.push(ledge);
    return t;
  },
  /* 窗外遠方鐘塔的鐘：聽到這邊的鐘聲會亮起來回敲 */
  far(room,d){
    const s=room.s,x=d.x,y=d.y;
    s.add.image(x,y,zoneWindow(room,"z-cv-farbell",100,128,[52,172,104,170],[13,11,74,109],(ctx,fade,px,py,pw,ph)=>{
      ctx.fillStyle=fade(px+14,0,px+pw-14,0,[[0,"#2c3660"],[1,"#141b38"]]);ctx.fillRect(px+16,py+52,pw-32,ph); /* 遠方鐘塔 */
      ctx.beginPath();ctx.moveTo(px+8,py+53);ctx.lineTo(px+pw/2,py+22);ctx.lineTo(px+pw-8,py+53);ctx.fill();
      ctx.fillStyle="rgba(5,8,22,.85)";zoneArch(ctx,px+23,py+58,pw-46,46,16);ctx.fill();
    })).setScale(.5).setDepth(2.4);
    const im=s.add.image(x,y+10,s.textures.exists("z-farbell-off")?"z-farbell-off":zoneStandIn(s,40,52)).setDepth(2.5);
    const fit=key=>{if(s.textures.exists(key)){im.setTexture(key);im.setScale(52/im.height)}};
    fit("z-farbell-off");room.plate(x,y-76,"遠方的鐘");
    const lit=on=>{fit(on?"z-farbell-on":"z-farbell-off")};
    return {
      ring:()=>room.later(450,()=>{lit(true);playCue("prop-bell",1.7);s.fxRing(x,y+8,0xffd24a,1.7);
        s.tweens.add({targets:im,angle:{from:-16,to:16},duration:120,yoyo:true,repeat:3,onComplete:()=>im.setAngle(0)});
        room.later(2200,()=>{if(!room.done(room.data.solve))lit(false)})}),
      solved:flag=>{if(flag===room.data.solve)lit(true)}};
  },
  /* 沙漏：趕不上三次以後才出現，翻過來鐘就不倒數 */
  hourglass(room,d){
    const s=room.s,x=d.x,B=d.base,g=s.add.graphics().setDepth(6.4);
    const plate=room.plate(x,B-92,"沙漏");
    const draw=()=>{const on=room.fails>=3;g.clear();plate.setVisible(on);if(!on)return;
      g.fillStyle(0x6a4416,1).fillRect(x-18,B-66,36,7).fillRect(x-18,B-12,36,7);
      g.fillStyle(room.free?0x8fd8ff:0xffd76a,1).fillTriangle(x-13,B-59,x+13,B-59,x,B-36).fillTriangle(x-13,B-12,x+13,B-12,x,B-36);
      g.lineStyle(2,0xfff4d6,.9).strokeTriangle(x-13,B-59,x+13,B-59,x,B-36).strokeTriangle(x-13,B-12,x+13,B-12,x,B-36)};
    const use=()=>{room.free=!room.free;playCue("gear-equip");room.say0(room.free?"沙漏翻過來了：鐘不倒數，慢慢走。":"沙漏轉回來了：鐘照常倒數。")};
    const t={r:50,glowAt:[x,B-36],mark:()=>room.puzzleOpen&&!room.free?"new":"seen",update:()=>{t.use=room.fails>=3?use:null;draw()}};
    return t;
  }
});

Object.assign(ZONES.rooms,{
  /* ---------- 鐘樓一：認識計時 ---------- */
  belfry1:{name:"鐘樓・鐘梯",node:"belfry",width:1170,bg:"z-bg-belfry",ledge:"brass",gaps:[],platforms:[{x1:222,x2:322,top:345},{x1:662,x2:1170,top:285}],solve:"belfry1",show:"bell",
    goal:"目標：搭升降台到上層",doneGoal:"目標：走進下一間",
    intro:"上層的門太高了。旁邊有一口鐘，和一塊掛著鐵鍊的升降台。",doneText:"上來了！高處的門打開了。",
    keeperTalk:["鐘聲只能讓平台動一陣子。下一間有兩塊。"],
    hints:[{at:40,text:"敲敲看那口鐘，注意哪裡在動。"},
      {at:80,text:"鐘響完，升降台才會動。趁這一下站上去。",glow:"bell"},
      {at:120,text:"看淡淡的影子：鐘響以後平台往上走，你要在上面。",glow:"bell",demo:"bell"}],
    ring:room=>{const L=room.thing("lift");if(room.free&&L.target===L.high&&room.rider!==L)L.go(L.low);else L.start(zoneBellSecs(room))},
    rule:(room,rider)=>{const L=room.thing("lift"),m=room.memo;
      zoneAboard(room,L,rider,"aboard"); /* v92 要從下面搭上來；二段跳或飛上去踩到頂的不算 */
      if(rider===L&&L.ledge.top<=L.high+.5){
        if(m.aboard){room.solve("belfry1");L.lock(L.high);return}
        if(!m.told){m.told=true;room.say0("要從下面搭升降台上來才算。")}
      }else m.told=false;
      if(rider!==L)m.riding=false;else if(!m.riding&&L.ledge.top>L.high+.5){m.riding=true;room.say0("站到頂再離開！")} /* 半路跳去門口不算 */
      if(zoneLate(room,"lift",L))zoneFail(room)},
    things:[
      {type:"door",id:"back",x:90,to:"court",at:"belfry",label:"回前庭"},
      {type:"lamp",id:"lamp",x:1040},
      {type:"chest",id:"belfry-chest",x:272,base:345},
      {type:"bell",id:"bell",x:420,art:"sun",label:"日鐘",watch:"lift"},
      {type:"lift",id:"lift",x1:520,x2:655,low:GROUND_Y,high:285,speed:92,delay:1.8,call:true,answer:285},
      {type:"hourglass",id:"glass",x:800},
      zoneNext(862,"belfry2","belfry1",{base:285,needMsg:"門還鎖著：要搭升降台，站到頂再離開。"})]},
  /* ---------- 鐘樓二：兩台一起動，在中間換乘 ---------- */
  belfry2:{name:"鐘樓・雙升降台",node:"belfry",width:1170,bg:"z-bg-belfry",ledge:"brass",gaps:[],platforms:[{x1:150,x2:250,top:235},{x1:610,x2:1170,top:212}],solve:"belfry2",show:"bell",
    goal:"目標：換乘到右邊的升降台上去",doneGoal:"目標：走進下一間",
    intro:"一口鐘，兩塊升降台。一塊往上、一塊往下，會在中間碰頭停一下。",doneText:"接上了！機關扣住了。",
    keeperTalk:["兩塊平台碰頭的時候，可以從這塊走到那塊。"],
    hints:[{at:40,text:"敲鐘以後，看兩塊平台在哪裡碰頭。"},
      {at:80,text:"敲完鐘，趁升降台還沒動，站上左邊那塊。",glow:"bell"},
      {at:120,text:"兩塊停在一起的時候，往右走過去。",glow:"bell",demo:"bell"}],
    ambush:{flag:"belfry2-fight",mobs:[[360,"gargoyle"],[460,"imp"],[550,"skeleton"]]},
    ring:room=>{
      const A=room.thing("liftA"),B=room.thing("liftB");
      room.memo.rung=true;
      if(room.free&&A.target===A.high&&room.rider!==B){A.go(A.low);B.go(B.high);return}
      const secs=room.free?null:1.8+2.5+(room.fails>=2?3:1.5); /* 敲完等 1.8 秒、走 2.5 秒碰頭，停一下就各自回去 */
      A.start(secs);B.start(secs);
    },
    rule:(room,rider)=>{
      const A=room.thing("liftA"),B=room.thing("liftB"),b=room.s.hero.body,m=room.memo;
      /* 一定要敲過鐘、左邊那塊真的載著人升起來，再換到右邊才算（二段跳、蝙蝠直接上右台不算） */
      /* 兩台都要在交會高度附近（前後各約一秒，走早走晚一點都算）：剛起飛就飛過去、或右台還高高在上就跳上去，都不算 */
      zoneAboard(room,A,rider,"aboard"); /* v92 左台要從下面搭起：二段跳直接踩到上面那截不算 */
      if(rider===A){if(m.rung&&m.aboard&&A.ledge.top<=A.high+BELFRY_MEET)m.chain="A"}
      else if(rider===B){if(m.chain==="A")m.chain=B.ledge.top>=B.low-BELFRY_MEET?"AB":""}
      else if(b.blocked.down&&Math.abs(b.bottom-GROUND_Y)<3||m.chain==="A"&&A.ledge.top>=A.low-1)m.chain="";
      const level=rider===A&&m.chain==="A"&&Math.abs(A.ledge.top-B.ledge.top)<4;
      if(level&&!m.level){const s=room.s,x=(A.ledge.x2+B.ledge.x1)/2,y=A.ledge.top; /* 兩台齊平那一刻：喊一聲、兩塊亮一下 */
        s.floatText(x,y-150,"現在往右走！","#ffe694",32,false,"rgba(10,12,28,.86)");room.say0("兩台齊平了，現在往右走！");playCue("quiz-ok",1.3);
        for(const L of [A,B])s.fxRing((L.ledge.x1+L.ledge.x2)/2,y,0xffe694,1.3)}
      m.level=level;
      if(rider===B&&B.ledge.top<=B.high+.5){
        if(m.chain==="AB"){room.solve("belfry2");A.lock(A.high);B.lock(B.high);return}
        if(!m.told){m.told=true;room.say0("門沒有反應。要先搭左邊那塊，碰頭時走過來，機關才接得上。")}
      }else m.told=false;
      if(room.free&&rider===B&&B.ledge.top>=B.low-.5&&!m.leaving){m.leaving=true;room.later(600,()=>{m.leaving=false;if(room.rider===B){A.go(A.low);B.go(B.high)}})}
      if(zoneLate(room,"lift",B)&&m.chain!=="AB")zoneFail(room);
    },
    things:[
      {type:"door",id:"back",x:90,to:"belfry1",at:"next",label:"回上一間"},
      {type:"bell",id:"bell",x:235,art:"moon",label:"月鐘",watch:"liftA",urgent:.8},
      {type:"chest",id:"belfry-sky",x:200,base:235},
      {type:"lift",id:"liftA",x1:318,x2:450,low:GROUND_Y,high:295,speed:70,delay:1.8,call:true,answer:295},
      {type:"lift",id:"liftB",x1:462,x2:594,low:295,high:212,home:"high",speed:34,delay:1.8,answer:212},
      {type:"hourglass",id:"glass",x:760},
      {type:"lamp",id:"lamp",x:880},
      zoneNext(830,"belfry3","belfry2",{base:212,needMsg:"門還鎖著：要從左邊的升降台換到右邊，機關才接得上。",...zoneGuarded("belfry2-fight")})]},
  /* ---------- 鐘樓三：兩段計時，等遠方回敲 ---------- */
  belfry3:{name:"鐘樓・回聲橋",node:"belfry",width:1170,bg:"z-bg-belfry",ledge:"brass",gaps:[],platforms:[{x1:436,x2:622,top:295},{x1:778,x2:1050,top:295}],solve:"belfry3",show:"bellA",
    goal:"目標：走到右邊高台",
    doneGoal:textTable(
      [w=>w.keys.includes("bell"),"目標：從右邊的地板口跳回前庭"],
      "目標：拿走鐘的鑰匙"),
    intro:"左邊一塊升降台，右邊的橋收著。中層還掛著另一口鐘。",doneText:"走過來了！橋扣住了，不會再收回去。",
    keeperTalk:["這裡的鐘聲要等遠方回敲。沒有回音，橋就不會動。"],
    hints:[{at:40,text:"先想辦法上到中層。下面那口鐘管哪一塊？",when:room=>room.thing("lift").locked===null},
      {at:80,text:"搭上升降台以後，敲中層那口鐘。",glow:"bellB",when:room=>room.thing("lift").locked===null},
      {at:120,text:"遠方的鐘回敲，橋就會伸出來。趁它沒收回去走過去。",glow:"bellB",demo:"bellB"}],
    /* 現在敲了不會有新結果：日鐘在升降台扣住以後、月鐘在升降台還沒停到上面時 */
    dull:(room,id)=>{const L=room.thing("lift");return id==="bellA"?L.locked!==null:L.locked===null&&Math.abs(L.ledge.top-L.high)>1},
    ring:(room,id)=>{
      const L=room.thing("lift");
      if(id==="bellA"){if(L.locked!==null)room.say0("升降台已經扣住了。站到它下面，它會下來接你。");else L.start(zoneBellSecs(room));return}
      if(L.locked===null&&Math.abs(L.ledge.top-L.high)>1){room.say0("月鐘還沒接上：要趁升降台停在上面的時候敲。");room.s.floatText(545,150,"月鐘還沒接上","#ffd0a0",26,false,"rgba(10,12,28,.86)");return}
      if(L.locked===null){L.lock(L.high);room.say0("月鐘接上了！升降台扣在中層。聽，遠方的鐘……")}
      room.thing("far").ring();const secs=zoneBellSecs(room);
      const span=room.thing("span"),ticket=span.ticket;
      room.later(900,()=>{if(span.ticket===ticket)span.extend(secs)});
    },
    rule:(room,rider)=>{
      const P=room.thing("span"),h=room.s.hero,m=room.memo;
      if(rider===P)m.crossed=true;else if(!P.on)m.crossed=false;
      if(m.crossed&&h.body.blocked.down&&Math.abs(h.body.bottom-P.demoTo)<4&&h.x>P.ledge.x1+P.full){room.solve("belfry3");return}
      const lift=zoneLate(room,"lift",room.thing("lift")),span=zoneLate(room,"span",P);if(lift||span)zoneFail(room);
    },
    things:[
      {type:"door",id:"back",x:90,to:"belfry2",at:"next",label:"回上一間"},
      {type:"bell",id:"bellA",x:205,art:"sun",label:"日鐘",watch:"lift"},
      {type:"lift",id:"lift",x1:296,x2:428,low:GROUND_Y,high:295,speed:90,delay:1.8,call:true,answer:295},
      {type:"bell",id:"bellB",x:545,base:295,art:"moon",label:"月鐘",watch:"span"},
      {type:"far",id:"far",x:700,y:190},
      {type:"span",id:"span",x1:622,x2:778,top:295,back:560},
      {type:"hourglass",id:"glass",x:740},
      {type:"lamp",id:"lamp",x:1010},
      {type:"key",id:"key",x:835,base:295,key:"bell",short:"belfry",need:"belfry3",needMsg:"鑰匙被扣著。要讓橋接上、走過來才行。",way:"右邊地板的鐵柵打開了，跳下去就是前庭。"},
      {type:"door",id:"home",x:920,base:295,to:"court",at:"belfry",label:"回前庭",ready:room=>zoneWorld().keys.includes("bell"),needMsg:"台座上的鑰匙還沒拿。"}]}
});

/* ===== 內門機房：城門後面、守衛廳前面的三間房，把鏡子（光）、水池（水）、鐘混在一起用 =====
   一、光＋鐘：先把兩面鏡子轉好再敲鐘。二、水＋光：同一池水，滿的時候幫你爬，退了才放光過去。
   三、水＋光＋鐘：有光鐘才敲得響；升降台趁在上面時被浮箱頂著的感應板扣住，大光石的石罩才打開。 */
const ZONE_POOL=370; /* 機房水面高一點：浮箱正好擋住墊高鏡子的平射光，地面單跳也上得了浮箱 */
const zoneEngineSecs=room=>room.free?null:room.data.secs[room.fails>=2?1:0];
const zoneEngineRing=room=>{const L=room.thing("lift");room.memo.rung=true;
  if(room.free&&L.target===L.high&&room.rider!==L){L.go(L.low);return}L.start(zoneEngineSecs(room))};
Object.assign(ZONE_PARTS,{
  /* 看得見的鐵鍊：points 串起來。lit 條件成立時亮起；taut 旗標立起前中段垂著，立起後拉直；drop 旗標立起就鬆脫掉下 */
  chain(room,d){
    const s=room.s,glow=s.add.graphics().setDepth(5.9).setBlendMode(Phaser.BlendModes.ADD);
    let slack=d.taut&&!room.done(d.taut)?1:0,lit=null,fallen=false,shown=-1;
    /* 橫的那幾段分成八小節，鬆的時候才垂得下去 */
    const runs=d.points.slice(1).map((b,i)=>{const a=d.points[i],n=a[1]===b[1]?8:1;return {a,b,n,parts:Array.from({length:n},()=>zoneLinks(s,5.95))}});
    const lay=()=>{
      let at=0;
      for(const {a,b,n,parts} of runs){
        const p=k=>[a[0]+(b[0]-a[0])*k/n,a[1]+(b[1]-a[1])*k/n+(n>1?Math.sin(k/n*Math.PI)*slack*26:0)];
        parts.forEach((im,k)=>{at+=zoneLay(im,...p(k),...p(k+1),at)});
      }
      glow.clear();if(!lit)return;
      for(const [width,alpha] of [[20,.035],[12,.06],[6,.09]]){
        glow.lineStyle(width,0xffb648,alpha);
        for(const {a,b,n} of runs){glow.beginPath().moveTo(...a);for(let k=1;k<=n;k++)glow.lineTo(a[0]+(b[0]-a[0])*k/n,a[1]+(b[1]-a[1])*k/n+(n>1?Math.sin(k/n*Math.PI)*slack*26:0));glow.strokePath()}
      }
    };
    const all=runs.flatMap(r=>r.parts),tint=on=>all.forEach(im=>im.setTint?im.setTint(on?0xffd39a:0x8d8a96):null);
    const t={solved:(flag,now)=>{
      if(flag===d.drop){fallen=true;glow.setVisible(false);if(now)all.forEach(im=>im.setVisible(false));else{playSfx("hit",{crash:true});s.tweens.add({targets:all,y:"+=70",alpha:0,duration:650,ease:"Quad.In"})}}
      if(flag===d.taut){if(now)slack=0;else s.tweens.addCounter({from:slack,to:0,duration:500,ease:"Back.Out",onUpdate:tw=>{slack=tw.getValue()}})}
    },update:time=>{
      if(fallen)return;const on=d.lit?!!d.lit(room):false;
      if(on!==lit||slack!==shown){if(on&&lit===false)s.fxSpark(d.points[0][0],d.points[0][1],1,0xffd772);lit=on;shown=slack;tint(on);lay()}
      glow.setAlpha(.8+Math.sin(time/260)*.2);
    }};
    return t;
  },
  /* 升降台兩側的銅卡爪：扣住旗標立起時合攏 */
  claws(room,d){
    const s=room.s,key=stoneArt(s,"z-cv-claw",44,56,({ctx})=>{
      const path=()=>{ctx.beginPath();ctx.moveTo(14,42);ctx.quadraticCurveTo(10,26,18,16);ctx.quadraticCurveTo(26,9,39,16)};
      const brass=document.createElement("canvas");brass.width=44;brass.height=56;const q=brass.getContext("2d");
      if(s.textures.exists("z-bridge-gear"))q.drawImage(s.textures.get("z-bridge-gear").getSourceImage(),4,0,44,28,0,0,44,56);else{q.fillStyle="#8a6420";q.fillRect(0,0,44,56)}
      ctx.lineCap="round";path();ctx.lineWidth=13;ctx.strokeStyle="#140b04";ctx.stroke();
      path();ctx.lineWidth=10;ctx.strokeStyle=ctx.createPattern(brass,"no-repeat");ctx.stroke();
      brass.width=brass.height=0;
      ctx.save();ctx.translate(-1.5,-2);path();ctx.lineWidth=2;ctx.strokeStyle="rgba(255,226,160,.55)";ctx.stroke();ctx.restore();
      ctx.save();ctx.translate(2,2.5);path();ctx.lineWidth=2.5;ctx.strokeStyle="rgba(0,0,0,.45)";ctx.stroke();ctx.restore();
      const hinge=ctx.createRadialGradient(11,39,1,14,42,13);hinge.addColorStop(0,"#f2d58c");hinge.addColorStop(.45,"#9c7028");hinge.addColorStop(1,"#2a1906");
      ctx.fillStyle=hinge;ctx.beginPath();ctx.arc(14,42,12,0,7);ctx.fill();ctx.lineWidth=1.5;ctx.strokeStyle="#140b04";ctx.stroke();
      ctx.fillStyle="#2a1906";ctx.beginPath();ctx.arc(14,42,3.5,0,7);ctx.fill();
    });
    const jaw=side=>stoneImage(s,key,0,0).setPosition(side<0?d.x1-4:d.x2+4,d.y).setFlipX(side>0).setOrigin(side<0?14/44:30/44,42/56).setDepth(6.45).setAngle(side*46).setTint(0xb4a8b8);
    const jaws=[jaw(-1),jaw(1)],halos=[d.x1+6,d.x2-6].map(x=>s.add.image(x,d.y-18,"dress-glow").setBlendMode(Phaser.BlendModes.ADD).setTint(0xffb648).setScale(1.5).setAlpha(.4).setDepth(6.4).setVisible(false));
    const shine=()=>{jaws.forEach(j=>j.setTint(0xffffff));halos.forEach(h=>h.setVisible(true))};
    const t={shut:false,solved:(flag,now)=>{
      if(flag!==d.flag||t.shut)return;t.shut=true;
      if(now){jaws.forEach(j=>j.setAngle(0));shine();return}
      room.later(900,()=>{s.tweens.add({targets:jaws,angle:0,duration:180,ease:"Back.Out"});shine();playSfx("hit",{crash:true});playCue("gear-equip",.7);s.fxShake(220,.006);s.fxSpark(d.x1,d.y-20,1.4,0xffe27a);s.fxSpark(d.x2,d.y-20,1.4,0xffe27a)});
    }};
    return t;
  },
  /* 牆上的大齒輪：平常不動，整座機房推開時一起轉 */
  gears(room,d){
    const s=room.s,key="z-engine-gear",has=s.textures.exists(key),tex=has&&s.textures.get(key);
    if(has&&!tex.has("g0"))for(let i=0;i<10;i++)tex.add("g"+i,0,i*192,0,192,192);
    const list=d.at.map(([x,y,r],i)=>({dir:i%2?-1:1,x,turn:i*3,
      im:has?s.add.image(x,y,key,"g0").setScale(r/84).setDepth(2.3).setTint(0x8c8498):s.add.circle(x,y,r,0x3a2c18,.6).setDepth(2.3)}));
    /* 轉六十度花紋就重複了：依角度換格子，明暗永遠留在同一邊 */
    const show=o=>{if(has)o.im.setFrame("g"+Math.floor((((o.turn*o.dir)%60+60)%60)/6))};
    list.forEach(show);
    return {solved:(flag,now)=>{
      if(flag!==d.flag)return;
      const lit=o=>{if(has)o.im.setTint(0xfff0dc)};
      if(now){list.forEach(lit);return}
      for(let i=0;i<5;i++)room.later(i*380,()=>{playCue("gear-equip",.6+i*.08);s.fxShake(260,.004)});
      list.forEach((o,i)=>{lit(o);s.tweens.addCounter({from:o.turn,to:o.turn+240,duration:2600,ease:"Quad.InOut",onUpdate:tw=>{o.turn=tw.getValue();show(o)}});room.later(500+i*350,()=>s.fxPillar(o.x,1))});
    }};
  }
});

Object.assign(ZONES.rooms,{
  /* ---------- 機房一：光＋鐘 ---------- */
  engine1:{name:"內門機房・升光間",node:"engine",width:1170,bg:"z-bg-engine",ledge:"brass",gaps:[],platforms:[],solve:"engine1",show:"m2",secs:[6,10],
    afterMobs:{mobs:[[360,"skeleton"],[520,"imp"]],range:[270,940]},
    goal:"目標：讓月光照到高處的光石",doneGoal:textTable(
      [()=>zoneEngineDone(),"目標：走進守衛廳"],
      "目標：走進下一間"),
    intro:"日鐘一敲，升降台載著鏡子上去，沒多久又降回來。",doneText:"光石亮了，石門開了。",
    keeperTalk:["不錯。下一間得跟水打交道。"],
    hints:[{at:40,text:"升降台不會等人。敲鐘之前，先想光要走哪條路。",glow:"m2"},
      {at:80,text:"兩面鏡子在下面都能轉：地上的對準台子停的高度，台上的對準光石。",glow:"m1"},
      {at:120,text:"兩面鏡子轉好，再敲日鐘。",glow:"bell",demo:"bell"}],
    ring:zoneEngineRing,
    rule:room=>{if(zoneLate(room,"lift",room.thing("lift")))zoneFail(room)},
    things:[
      {type:"door",id:"back",x:60,to:"court",at:"gate",label:"回前庭"},
      {type:"lamp",id:"lamp",x:172},
      {type:"mirror",id:"m1",x:290,raise:14,answer:2,states:[{face:"wall",to:null},{face:"upleft",to:{x:120,y:170}},{face:"upright",to:{x:440,y:164}}]},
      {type:"lift",id:"lift",x1:385,x2:495,low:GROUND_Y,high:240,speed:130,delay:1.8,hold:true,answer:240,lockFlag:"engine1"},
      {type:"mirror",id:"m2",x:440,ride:"lift",parallel:true,front:true,answer:2,states:[{face:"wall",to:null},{face:"upleft",to:{x:240,y:60}},{face:"upright",to:{x:900,y:172}}]},
      {type:"spot",id:"spot-top",x:440,y:164},
      {type:"hourglass",id:"glass",x:600},
      {type:"bell",id:"bell",x:840,art:"sun",label:"日鐘",watch:"lift"},
      {type:"lightstone",id:"eye",x:900,y:172,opens:true,keep:true,when:room=>!!room.memo?.rung&&room.thing("lift").ledge.top<=246},
      {type:"light",id:"light",from:{x:200,y:40},to:"m1"},
      {type:"door",id:"to-square",x:955,to:"square",at:"back",label:"守衛廳",when:()=>zoneEngineDone()},
      {type:"stone",id:"stone",x:1065,flag:"engine1"},
      zoneNext(1130,"engine2","engine1")]},
  /* ---------- 機房二：水＋光 ---------- */
  engine2:{name:"內門機房・水光間",node:"engine",width:1170,bg:"z-bg-engine",ledge:"brass",gaps:[],platforms:[{x1:300,x2:475,top:285}],solve:"engine2",show:"crate",
    goal:textTable(
      [w=>w.solved.includes("engine2-chain"),"目標：讓月光照到右邊的光石"],
      "目標：讓鏡子上的鐵鍊鬆開"),
    doneGoal:"目標：走進下一間",
    intro:"高台上的鏡子纏著鐵鍊，另一頭接到水池上方。",doneText:"光石亮了！",
    keeperTalk:["浮箱能墊腳，也能擋光。下一間再加一口鐘。"],
    hints:[{at:40,text:"順著鐵鍊看過去。那一頭，什麼東西碰得到？",glow:"crate",when:room=>!room.done("engine2-chain")},
      {at:80,text:"放掉水，把箱子推到感應板下面，再放水。",glow:"crate",demo:"crate",when:room=>!room.done("engine2-chain")},
      {at:40,text:"鐵鍊鬆了。月光要轉兩次，才到得了右邊的光石。",glow:"m1",when:room=>room.done("engine2-chain")},
      {at:80,text:"高台的鏡子把光往下送，地上的鏡子再往右送。",glow:"m2",demo:"m2",when:room=>room.done("engine2-chain")},
      {at:120,text:"浮箱會擋光。鏡子轉好以後，把水排掉。",glow:"valve",demo:"valve",when:room=>room.done("engine2-chain")}],
    ambush:{flag:"engine2-fight",mobs:[[560,"imp"],[680,"skeleton"],[800,"grimoire"]]},
    things:[
      {type:"door",id:"back",x:60,to:"engine1",at:"next",label:"回上一間"},
      {type:"mirror",id:"m2",x:230,raise:14,answer:2,states:[{face:"wall",to:null},{face:"upright",to:{x:560,y:120}},{face:"right",to:{x:900,y:380}}]},
      {type:"mirror",id:"m1",x:347,base:285,lock:"engine2-chain",answer:2,states:[{face:"wall",to:null},{face:"right",to:{x:640,y:209}},{face:"left",to:{x:230,y:380}}]},
      {type:"chest",id:"engine-chest",x:457,base:285},
      {type:"chain",id:"chain",points:[[492,318],[492,150],[347,150],[347,170]],drop:"engine2-chain",lit:room=>room.thing("plate").pressed()},
      {type:"pool",id:"pool",x1:480,x2:750,full:true,answer:false,floatY:ZONE_POOL},
      {type:"crate",id:"crate",slots:[520,615,710],pools:["pool","pool","pool"],start:2,goal:0,answer:0,blocks:true,wide:92},
      {type:"plate",id:"plate",x:494,crate:"crate",pool:"pool",slot:0,floatY:ZONE_POOL,wide:46,unlock:"engine2-chain"},
      {type:"pipe",id:"pipe",color:"drop",points:[[820,390],[820,200],[700,200],[700,456]],badge:[760,200]},
      {type:"valve",id:"valve",x:820,color:"drop",pools:["pool"],keep:true},
      {type:"lightstone",id:"eye",x:900,y:380,post:64,opens:true,keep:true,when:room=>room.done("engine2-chain")},
      {type:"light",id:"light",from:{x:347,y:40},to:"m1"},
      {type:"lamp",id:"lamp",x:985},
      {type:"stone",id:"stone",x:1065,flag:"engine2-fight"},
      zoneNext(1130,"engine3","engine2",zoneGuarded("engine2-fight"))]},
  /* ---------- 機房三：水＋光＋鐘 ---------- */
  engine3:{name:"內門機房・總樞間",node:"engine",width:1170,bg:"z-bg-engine",ledge:"brass",gaps:[],platforms:[],solve:"engine3",show:"m1",secs:[12,16],
    goal:textTable(
      [w=>w.solved.includes("engine3-lock"),"目標：讓月光照到內門的大光石"],
      "目標：把升降台扣在上面"),
    doneGoal:"目標：走進守衛廳",
    intro:"內門的大光石蓋著石罩，鐵鍊接在升降台上。",doneText:"整座機房轉起來，內門開了。",
    keeperTalk:["三道機關全通了。守衛廳就在前面。"],
    hints:[{at:40,text:"月鐘有時亮、有時暗。看看它旁邊那顆小光石。",glow:"m1",when:room=>!room.done("engine3-lock")},
      {at:80,text:"趁升降台還在上面，讓浮箱頂到感應板。",glow:"crate",demo:"crate",when:room=>!room.done("engine3-lock")},
      {at:120,text:"箱子先推到感應板下，照亮小光石敲鐘，最後放水。",glow:"valve",demo:"valve",when:room=>!room.done("engine3-lock")},
      {at:40,text:"石罩打開了。月光要怎麼走，才到得了大光石？",glow:"m1",when:room=>room.done("engine3-lock")},
      {at:80,text:"地上的鏡子把光送上升降台，上面那面再轉向大光石。",glow:"m2",demo:"m2",when:room=>room.done("engine3-lock")}],
    ring:zoneEngineRing,
    rule:room=>{
      const L=room.thing("lift");
      /* 到頂而且感應板被浮箱壓著就扣住（每一步都看，早放水晚放水都行） */
      if(!room.done("engine3-lock")){
        if(L.ledge.top<=L.high+.5&&room.thing("plate").pressed()){zoneEngineLock(room);return}
        if(zoneLate(room,"lift",L))zoneFail(room);
      }
    },
    things:[
      {type:"door",id:"back",x:60,to:"engine2",at:"next",label:"回上一間"},
      {type:"gears",id:"gears",flag:"engine3",at:[[150,180,54],[610,150,70],[760,200,42]]},
      {type:"lamp",id:"lamp",x:132},
      {type:"lift",id:"lift",x1:230,x2:340,low:GROUND_Y,high:345,speed:110,delay:1.2,hold:true,answer:345,lockFlag:"engine3-lock"},
      {type:"claws",id:"claws",x1:230,x2:340,y:345,flag:"engine3-lock"},
      {type:"mirror",id:"m2",x:285,ride:"lift",parallel:true,front:true,answer:2,states:[{face:"wall",to:null},{face:"upleft",to:{x:140,y:120}},{face:"right",to:{x:1075,y:280}}]},
      {type:"mirror",id:"m1",x:400,raise:14,answer:2,states:[{face:"wall",to:null},{face:"right",to:{x:850,y:380}},{face:"upleft",to:{x:285,y:269}}]},
      {type:"chain",id:"pull",points:[[680,296],[680,226],[352,226],[352,332]],taut:"engine3-lock",lit:room=>room.thing("plate").pressed()||room.done("engine3-lock")},
      {type:"chain",id:"hoodline",points:[[218,338],[218,100],[945,100],[1045,248]],taut:"engine3-lock",lit:room=>room.done("engine3-lock")},
      {type:"pool",id:"pool",x1:465,x2:725,full:true,answer:false,floatY:ZONE_POOL},
      {type:"crate",id:"crate",slots:[510,595,680],pools:["pool","pool","pool"],start:0,goal:2,answer:2,blocks:true,answerOn:"engine3-lock"},
      {type:"plate",id:"plate",x:680,crate:"crate",pool:"pool",slot:2,floatY:ZONE_POOL,wide:52},
      {type:"pipe",id:"pipe",color:"drop",points:[[790,390],[790,190],[705,190],[705,456]],badge:[748,190]},
      {type:"valve",id:"valve",x:790,color:"drop",pools:["pool"]},
      {type:"lightstone",id:"eye0",x:850,y:380,size:40,post:70},
      {type:"bell",id:"bell",x:905,art:"moon",label:"月鐘",watch:"lift",needLit:"eye0"},
      {type:"hourglass",id:"glass",x:208},
      {type:"stone",id:"stone",x:1075,flag:"engine3"},
      {type:"lightstone",id:"eye",x:1075,y:280,post:0,cover:"engine3-lock",coverAfter:1800,opens:true,keep:true,rideGate:true},
      {type:"light",id:"light",from:{x:400,y:40},to:"m1"},
      zoneNext(1130,"square","engine3",{label:"往守衛廳"})]}
});
/* 扣住的那一刻用一連串畫面交代：浮箱擋住光、鐘熄、感應板壓下、鐵鍊拉緊、卡爪咬住、石罩打開 */
function zoneEngineLock(room){
  room.solve("engine3-lock");
  room.say0("浮箱擋住光，月鐘暗下，感應板被頂住——");
  room.later(950,()=>room.say0("鐵鍊繃緊，卡爪扣住升降台！"));
  room.later(2100,()=>room.say0("石罩掀開了。"));
}
