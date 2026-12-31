"use strict";
/* v96 信鳥（使用者 2026-12-31：用鳥傳資料，要等鳥回來才走得下去；人先走了，鳥就找不到人）。
   房間資料擺兩種零件，用代號連起來，別的房間直接照抄就能用：
     {type:"bird-post",id,x,gate,r,window:{x,y},stay,tone,crows:[[x,"raven"],…]}  鳥架一座、信鳥一隻、櫃台的窗一扇
     {type:"bird-gate",id,x,flag,back}                                          石門：上面每個信槽對一座鳥架，全亮才升起
   規則：放鳥 → 飛進窗裡 → 帶著回信飛回來 → 人在鳥架左右 r 以內才收得到；不在就繞三圈找人，還是等不到就把信帶回去，可以再放。
   收到的槽一直亮著，另一隻沒接到也不清掉；離開房間才重來。門開過就一直開著。
   規格：docs/共識_v96_編輯器與信鳥.md。 */
const BIRD={speed:160,wait:4,upset:2,away:1.4,perch:130,arc:26,scare:54,crowGap:.6,open:.7};
const BIRD_TONES={white:{css:"#fff2cf",color:0xffe9b8},blue:{css:"#9fd4ff",color:0x7fc4ff}};

/* ---------- 一趟怎麼走：純計算，不碰畫面（tests/bird-post-v96.test.cjs） ---------- */
const BirdLogic={
  make(from,win,stay){return {state:"perch",t:0,at:0,from,win,stay,scared:false,got:false,x:from[0],y:from[1],fly:Math.hypot(win[0]-from[0],win[1]-from[1])/BIRD.speed}},
  /* 去、在窗裡、回來，一趟幾秒 */
  trip(b){return b.fly*2+b.stay},
  send(b){if(b.state!=="perch"||b.got)return false;b.state="out";b.t=0;b.scared=false;return true},
  /* near＝人在鳥架旁；crow＝有烏鴉碰到牠。回傳這一步發生的事：in 進窗、back 帶信出來、scare 嚇到、seek 找不到人、got 收到、gone 把信帶回去、home 空手回架 */
  step(b,sec,near,crow){
    b.t+=sec;
    const to=(s,left=0)=>{b.state=s;b.t=left};
    const along=(p,back)=>{const k=back?1-p:p;b.x=b.from[0]+(b.win[0]-b.from[0])*k;b.y=b.from[1]+(b.win[1]-b.from[1])*k-Math.sin(k*Math.PI)*BIRD.arc};
    if(b.state==="out"){
      along(Math.min(1,b.t/b.fly));
      if(b.t>=b.fly){to("in",b.t-b.fly);return "in"}
    }else if(b.state==="in"){
      if(b.t>=b.stay){to("back",b.t-b.stay);b.at=0;return "back"}
    }else if(b.state==="back"){
      b.at=Math.min(b.fly,b.at+sec);along(b.at/b.fly,true);
      if(crow&&!b.scared&&b.at<b.fly){b.scared=true;to("up");return "scare"}
      if(b.at>=b.fly){if(near){b.got=true;to("perch");return "got"}to("seek");return "seek"}
    }else if(b.state==="up"){
      along(b.at/b.fly,true);b.y-=Math.sin(Math.min(1,b.t/BIRD.upset)*Math.PI)*90;
      if(b.t>=BIRD.upset)to("back");
    }else if(b.state==="seek"){
      const a=b.t/BIRD.wait*Math.PI*6;
      b.x=b.from[0]+Math.sin(a)*70;b.y=b.from[1]-26-Math.abs(Math.sin(a/2))*22;
      if(near){[b.x,b.y]=b.from;b.got=true;to("perch");return "got"}
      if(b.t>=BIRD.wait){to("gone");return "gone"}
    }else if(b.state==="gone"){
      const p=Math.min(1,b.t/BIRD.away);b.x=b.from[0]+(b.win[0]-b.from[0])*p;b.y=b.from[1]+(b.win[1]-b.from[1])*p;
      if(b.t>=BIRD.away*2){to("perch");[b.x,b.y]=b.from;return "home"}
    }
    return "";
  }
};

/* ---------- 畫面（樣板先用程式畫的，好玩再換正式圖） ---------- */
const BirdArt={
  /* 同一隻鳥每個姿勢一樣大：身體都是同一顆，只換翅膀 */
  body(g,tone,mail){
    g.fillStyle(0x10131f,1).fillEllipse(0,1,38,24).fillCircle(15,-11,11);
    g.fillStyle(0xe9ecf6,1).fillEllipse(0,0,34,20).fillCircle(15,-11,9);
    g.fillStyle(0xb9c0d6,1).fillTriangle(-15,-3,-34,4,-14,7);
    g.fillStyle(0xf0b24a,1).fillTriangle(23,-13,33,-9,23,-7);
    g.fillStyle(0x141826,1).fillCircle(18,-13,2);
    g.fillStyle(tone,1).fillRect(5,-5,13,4); /* 領巾的顏色認得出是哪一座鳥架的 */
    g.fillStyle(0x6a4c22,1).fillRoundedRect(-5,10,13,8,3);
    if(mail){g.fillStyle(0xffe27a,1).fillRoundedRect(-3,8,16,11,3);g.lineStyle(1.5,0x8a6418,1).strokeRoundedRect(-3,8,16,11,3)}
  },
  WINGS:{
    perch:g=>{g.fillStyle(0xc9d0e4,1).fillEllipse(-5,0,25,13);g.lineStyle(1.5,0x8f98b8,1).strokeEllipse(-5,0,25,13)},
    up:g=>{g.fillStyle(0x10131f,1).fillTriangle(-13,-3,11,-3,-12,-43);g.fillStyle(0xd7ddee,1).fillTriangle(-10,-4,8,-4,-10,-38)},
    down:g=>{g.fillStyle(0x10131f,1).fillTriangle(-13,0,11,0,-14,32);g.fillStyle(0xc3cbe2,1).fillTriangle(-10,1,8,1,-12,27)}
  },
  key(s,pose,tone,mail){
    const key="bird-g-"+pose+"-"+tone+(mail?"-mail":"");
    if(!s.textures.exists(key))runBake(s,key,0,0,[-42,-48,84,84],g=>{this.body(g,BIRD_TONES[tone].color,mail);this.WINGS[pose](g)}).destroy();
    return key;
  },
  perch(s,x,y,tone,base){
    runBake(s,"bird-g-stand-"+tone,x,y,[-34,-8,68,base-y+12],g=>{
      const h=base-y;
      g.fillStyle(0x0d0f1a,1).fillRect(-6,10,12,h-10).fillRect(-30,6,60,9).fillRoundedRect(-22,h-12,44,14,4);
      g.fillStyle(0x7a5a24,1).fillRect(-4,10,8,h-14).fillRect(-28,8,56,5).fillRoundedRect(-20,h-10,40,10,3);
      g.fillStyle(0xe8c65a,1).fillRect(-28,8,56,1.5).fillRect(-4,10,2,h-14);
      g.fillStyle(BIRD_TONES[tone].color,1).fillTriangle(-6,18,14,18,4,58).fillRect(-6,16,20,3);
    }).setDepth(5.7);
  },
  /* 櫃台的窗：平常只有一點光，收到信才整扇亮 */
  window(s,x,y,tone){
    runBake(s,"bird-g-window",x,y,[-40,-48,80,100],g=>{
      g.fillStyle(0x0d0f1a,1).fillRoundedRect(-36,-44,72,92,{tl:36,tr:36,bl:4,br:4});
      g.lineStyle(4,0xb08a3a,1).strokeRoundedRect(-34,-42,68,86,{tl:34,tr:34,bl:3,br:3});
      g.fillStyle(0xb08a3a,1).fillRect(-39,43,78,7);
    }).setDepth(2.55);
    const pane=runBake(s,"bird-g-pane",x,y,[-30,-38,60,80],g=>{
      g.fillStyle(0xffffff,1).fillRoundedRect(-28,-36,56,76,{tl:28,tr:28,bl:2,br:2});
    }).setTint(BIRD_TONES[tone].color).setDepth(2.58).setAlpha(.3);
    runBake(s,"bird-g-bars",x,y,[-30,-38,60,80],g=>{g.fillStyle(0x2a2212,1).fillRect(-2,-36,4,76).fillRect(-28,-2,56,4)}).setDepth(2.6);
    return pane;
  }
};

/* {type:"bird-post"} 一座鳥架 */
function birdPostPart(room,d){
  const s=room.s,tone=BIRD_TONES[d.tone]?d.tone:"white",T=BIRD_TONES[tone],base=GROUND_Y,py=base-BIRD.perch,r=d.r??130;
  const bird=BirdLogic.make([d.x,py-16],[d.window.x,d.window.y],d.stay);
  BirdArt.perch(s,d.x,py,tone,base);
  const pane=BirdArt.window(s,d.window.x,d.window.y,tone);
  const im=s.add.image(bird.x,bird.y,BirdArt.key(s,"perch",tone)).setDepth(7.4);
  /* 等鳥的範圍：地上兩盞小燈，人站進去才亮 */
  const lamps=[-r,r].map(dx=>runBake(s,"bird-g-lamp",d.x+dx,base,[-9,-24,18,26],g=>{
    g.fillStyle(0x0d0f1a,1).fillRect(-3,-10,6,12).fillCircle(0,-15,8);g.fillStyle(0xffffff,1).fillCircle(0,-15,5)}).setTint(0x6a7190).setDepth(5.6));
  const gate=()=>room.thing(d.gate),lit=()=>!!gate()?.slotLit(d.id),open=()=>!!gate()?.isOpen();
  const near=()=>!s.dead&&Math.abs(s.hero.x-d.x)<=r;
  let batch=0,crowAt=-1,shown="",told=false;
  const crows=()=>s.mobs.getChildren().filter(m=>m.active&&!m.getData("dead")&&m.getData("kind")==="raven");
  const mine=()=>crows().filter(m=>m.getData("birdPost")===d.id);
  const callCrows=()=>{
    if(!d.crows?.length||mine().length)return;
    const free=batch++||BirdPosts.paid.has(room.key+d.id); /* 只有第一批有獎勵：可以一直放鳥，不能拿來刷 */
    const from=900+room.things.filter(t=>t.type==="bird-post").findIndex(t=>t.id===d.id)*20;
    BirdPosts.paid.add(room.key+d.id);
    room.spawnAmbush(d.crows.map(m=>[...m]),from,true);
    for(const m of s.mobs.getChildren().slice(-d.crows.length)){m.setData("birdPost",d.id);if(free)m.setData("noReward",true)}
  };
  const lampsOn=on=>lamps.forEach(l=>l.setTint(on?T.color:0x6a7190));
  const glow=(x,y,size=1)=>s.fxRing(x,y,T.color,size);
  const part={r:62,above:190,y:py,bird,
    box:{left:d.x-26,right:d.x+26,top:py-36,bottom:base-30},
    get waiting(){return bird.state!=="perch"},
    mark:()=>open()||lit()?"seen":bird.state==="perch"?"new":"", /* 牠在路上時不冒符號：該做的是等，不是按 */
    use:()=>room.trigger(part,"use"),
    act(){
      if(open()){room.say0("信都送到了，信鳥在休息。");return}
      if(lit()){room.say0("這封回信已經收到了，還差另一封。");return}
      if(!BirdLogic.send(bird)){if(bird.state!=="seek")room.say0("信鳥還沒回來，在燈旁邊等牠。");return}
      playSfx("bird-chirp");crowAt=BIRD.crowGap;
      if(!told){told=true;room.say0("信鳥出發了！留在鳥架旁邊，等牠把回信帶回來。")}
    },
    /* 倒下重來、門開了：烏鴉散掉 */
    calm(){for(const m of mine()){m.setData({noReward:true,dead:true});m.body.enable=false;for(const k of ["shadow","hpBg","hpFill","warnTxt"])m.getData(k)?.setVisible?.(false);
      s.tweens.add({targets:m,y:m.y-260,alpha:0,duration:900,onComplete:()=>{for(const k of ["shadow","hpBg","hpFill","warnTxt"])m.getData(k)?.destroy?.();m.destroy()}})}},
    update(time,dt){
      if(QuestUi.open||s.dead||room.phase==="scene")return; /* 看對話、倒下、演出時不計時 */
      const sec=Math.min(.1,dt/1000),was=bird.x;
      if(crowAt>=0&&(crowAt-=sec)<0)callCrows();
      const ev=BirdLogic.step(bird,sec,near(),bird.state==="back"&&crows().some(m=>Math.hypot(m.x-bird.x,m.y-bird.y)<BIRD.scare));
      if(ev==="in"){glow(bird.x,bird.y,1.4);playCue("prop-stamp",1.5)}
      else if(ev==="back")playSfx("bird-chirp",{rate:1.15});
      else if(ev==="scare"){playSfx("bird-chirp",{rate:1.5});s.floatText(bird.x,bird.y-40,"嚇到了！",T.css,20);room.say0("烏鴉來搶信！把牠們打退，信鳥才飛得回來。")}
      else if(ev==="seek"){playSfx("bird-chirp",{rate:.8});room.say0("信鳥回來了，可是找不到你！快回鳥架旁邊。")}
      else if(ev==="gone")room.say0("等不到人，信鳥把回信帶回去了。再放一次，這次等牠回來。");
      else if(ev==="got"){playCue("loot-get");glow(d.x,py-20,1.6);gate()?.receive(d.id,d.x,py-20,tone)}
      /* 圖跟著狀態走 */
      const st=bird.state,mail=["back","up","seek"].includes(st),fly=st!=="perch";
      pane.setAlpha(st==="in"?.85+Math.sin(time/60)*.15:.3+Math.sin(time/900+d.x)*.05);
      im.setVisible(st!=="in").setPosition(bird.x,bird.y+(fly?Math.sin(time/110)*3:0));
      const tex=BirdArt.key(s,fly?Math.floor(time/(st==="up"?60:110))%2?"up":"down":"perch",tone,mail);
      if(tex!==shown)im.setTexture(shown=tex);
      if(fly&&Math.abs(bird.x-was)>.05)im.setFlipX(bird.x<was);else if(!fly)im.setFlipX(bird.win[0]<d.x);
      lampsOn(fly&&near());
      part.box=fly||lit()||open()?null:part.box||{left:d.x-26,right:d.x+26,top:py-36,bottom:base-30}; /* 打烏鴉時不會誤敲到空鳥架 */
    }
  };
  return part;
}

/* {type:"bird-gate"} 石門：從地面砌到頂，關著的時候什麼型態都過不去 */
function birdGatePart(room,d){
  const s=room.s,G=GROUND_Y,half=26,got=new Set();
  let open=room.done(d.flag),art=null;
  const posts=room.data.things.filter(t=>t.type==="bird-post"&&t.gate===d.id),lights=new Map();
  const lintel=()=>runBake(s,"bird-g-lintel",d.x,0,[-34,0,68,26],g=>{g.fillStyle(0x0d0f1a,1).fillRect(-34,0,68,26);g.fillStyle(0x5a6284,1).fillRect(-32,0,64,22);g.fillStyle(0xc9a227,1).fillRect(-32,19,64,3)}).setDepth(6.5);
  const slot=(x,y,tone)=>{
    runBake(s,"bird-g-slot",x,y,[-15,-15,30,30],g=>{g.fillStyle(0x0d0f1a,1).fillCircle(0,0,14);g.lineStyle(3,0xc9a227,1).strokeCircle(0,0,12)}).setDepth(6.56);
    return runBake(s,"bird-g-slotlight",x,y,[-10,-10,20,20],g=>g.fillStyle(0xffffff,1).fillCircle(0,0,8.5)).setTint(BIRD_TONES[tone]?.color??0xffffff).setAlpha(.16).setDepth(6.58);
  };
  lintel();
  if(!open){
    art=EdgeWall.build(s,d.x+half,true,0,G+4).setDepth(6.4);
    posts.forEach((p,i)=>lights.set(p.id,slot(d.x,G-150-i*40,p.tone)));
  }
  room.walls.push({x:d.x,half,solid:true,on:()=>!open,art:art&&{o:art,top:-(G+4),bottom:0},
    msg:()=>posts.length>1?"石門要兩封回信都到齊才會開。":"石門要收到回信才會開。旁邊有一座鳥架。"});
  const raise=()=>{
    open=true;
    playCue("prop-stamp",.6);s.fxDust(d.x,G+2,1.8,.8);s.fxShake?.(160,.004);
    s.tweens.add({targets:[art,...s.children.list.filter(o=>o.depth>=6.55&&o.depth<=6.59&&Math.abs(o.x-d.x)<2)],y:"-="+(G+20),duration:BIRD.open*1000,ease:"Cubic.easeIn",onComplete:()=>art?.setVisible(false)});
  };
  return {gate:true,slotLit:id=>got.has(id),isOpen:()=>open,
    receive(id,x,y,tone){
      if(got.has(id)||open)return;
      got.add(id);
      const light=lights.get(id),star=s.add.star(x,y,5,5,13,BIRD_TONES[tone].color).setDepth(12);
      s.tweens.add({targets:star,x:d.x,y:light?.y??G-150,angle:360,duration:520,ease:"Cubic.easeIn",onComplete:()=>{
        star.destroy();light?.setAlpha(1);s.fxRing(d.x,light?.y??G-150,BIRD_TONES[tone].color,1.2);
        if(got.size<posts.length){room.say0("收到一封回信！石門上亮了一盞，還差一封。");playCue("save-chime",1.1);return}
        for(const t of room.things)if(t.type==="bird-post"&&posts.some(p=>p.id===t.id))t.calm();
        raise();room.solve(d.flag);
        room.say0("回信到齊，石門升起來了！");
      }});
    },
    update(){
      /* 從另一頭（捷徑）走過來的人：門自己升起，不會被關在外面；只算這次進房 */
      if(!open&&d.back&&!s.dead&&s.hero.x<d.x&&d.x-s.hero.x<d.back)raise();
    }};
}

const BirdPosts={paid:new Set()}; /* 這次開遊戲已經給過獎勵的烏鴉 */
if(typeof Castle!=="undefined"&&Castle.registerPart){Castle.registerPart("bird-post",birdPostPart);Castle.registerPart("bird-gate",birdGatePart)}
if(typeof module!=="undefined"&&module.exports)module.exports={BIRD,BirdLogic};
