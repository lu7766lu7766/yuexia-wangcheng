/* 城門・內門機房三間：吊鐘、沙漏、鐵鍊、齒輪的機關與房間資料。鐘樓三房在 zones-rooms-belfry.js。 */
"use strict";

/* ===== 吊鐘與時間 =====
   敲鐘以後平台只動一陣子，鐘上的光圈就是剩下的時間；趕不上兩次自動延長，三次以後可以翻沙漏不倒數。 */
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
      {type:"pool",id:"pool",x1:470,x2:760,full:true,answer:false,floatY:ZONE_POOL},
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
