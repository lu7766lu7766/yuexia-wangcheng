"use strict";
/* v96 信鳥（使用者 2026-12-31：用鳥傳資料，要等鳥回來才走得下去；人先走了，鳥就找不到人）。
   房間資料擺兩種零件，用代號連起來，別的房間直接照抄就能用：
     {type:"bird-post",id,x,base,gate,r,window:{x,y},stay,tone,crows:[[x,"raven"],…]}  鳥架一座（base＝站在哪一層，不寫就是地面）、信鳥一隻、櫃台的窗一扇
     {type:"bird-gate",id,x,flag,back}                                          石門：上面每個信槽對一座鳥架，全亮才升起
     gate 也可以指到 bird-mail：回信到了伸出石階，不升石門（js/puzzles/bird-mail.js，鐘樓用）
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

/* ---------- 畫面：assets/hd96/，圖沒載到時退回程式畫的簡單形狀 ---------- */
const BIRD_ART={"bird-sheet":"assets/hd96/bird.webp","bird-stand":"assets/hd96/bird-stand.webp","bird-window":"assets/hd96/bird-window.webp"};
/* bird.webp：站、翅膀舉高、翅膀往下三格，同一隻鳥、眼睛對齊；feet＝腳踩的位置，leg＝信筒 */
const BIRD_FRAME={w:206,h:278,feet:[139,241],leg:[96,219],scale:.42};
const BIRD_POSE={perch:0,up:1,down:2};
function birdArtFiles(key){return typeof ZONES!=="undefined"&&(ZONES.rooms[key]?.things||[]).some(t=>t.type==="bird-post")?Object.entries(BIRD_ART):[]}

const BirdArt={
  has:(s,k)=>s.textures.exists(k),
  bird(s,x,y){
    if(!this.has(s,"bird-sheet"))return s.add.ellipse(x,y,44,24,0xe9ecf6);
    const t=s.textures.get("bird-sheet"),F=BIRD_FRAME;
    for(let i=0;i<3;i++)if(!t.has(i))t.add(i,0,i*F.w,0,F.w,F.h);
    return s.add.image(x,y,"bird-sheet",0).setScale(F.scale).setOrigin(F.feet[0]/F.w,F.feet[1]/F.h);
  },
  pose(im,name,left){
    if(im.texture?.key!=="bird-sheet")return;
    const F=BIRD_FRAME;im.setFrame(BIRD_POSE[name]).setFlipX(left).setOrigin((left?F.w-F.feet[0]:F.feet[0])/F.w,F.feet[1]/F.h);
  },
  /* 一顆會亮的珠子：鳥架、櫃台、石門用同一種，看顏色就知道誰配誰 */
  orb(s,x,y,tone,depth,r=8){
    runBake(s,"bird-g-orb"+r,x,y,[-r-5,-r-5,r*2+10,r*2+10],g=>{g.fillStyle(0x0b0d18,1).fillCircle(0,0,r+4);g.lineStyle(2.5,0xb08a3a,1).strokeCircle(0,0,r+2)}).setDepth(depth);
    return runBake(s,"bird-g-orblight"+r,x,y,[-r-1,-r-1,r*2+2,r*2+2],g=>{g.fillStyle(0xffffff,.75).fillCircle(0,0,r);g.fillStyle(0xffffff,1).fillCircle(-r*.3,-r*.3,r*.45)})
      .setTint(BIRD_TONES[tone].color).setDepth(depth+.02);
  },
  stand(s,x,top,base,tone){
    const h=base+4-top;
    if(this.has(s,"bird-stand")){const im=s.add.image(x,base+4,"bird-stand").setOrigin(.5,1).setDepth(5.7);im.setScale(h/im.height)}
    else runBake(s,"bird-g-stand",x,top,[-34,0,68,h],g=>g.fillStyle(0x7a5a24,1).fillRect(-4,0,8,h).fillRect(-30,0,60,6)).setDepth(5.7);
    this.orb(s,x,top+34,tone,5.74,7).setAlpha(.95);
  },
  /* 櫃台的小塔：從上面用鏈子吊著；(x,y)＝窗子中央。平常暗，收到信整扇亮 */
  window(s,x,y,tone){
    if(this.has(s,"bird-window")){
      runChain(s,x,2.5,.75).setSize(8,Math.max(8,y-88));
      s.add.image(x,y,"bird-window").setOrigin(.5,196/380).setScale(.5).setDepth(2.55);
    }else runBake(s,"bird-g-window",x,y,[-36,-44,72,92],g=>g.lineStyle(4,0xb08a3a,1).strokeRoundedRect(-30,-40,60,82,{tl:28,tr:28,bl:3,br:3})).setDepth(2.55);
    const glow=runBake(s,"bird-g-pane",x,y,[-13,-24,26,48],g=>g.fillStyle(0xffffff,1).fillRoundedRect(-12,-22,24,44,{tl:12,tr:12,bl:1,br:1})).setTint(BIRD_TONES[tone].color).setBlendMode(Phaser.BlendModes.ADD).setDepth(2.58);
    this.orb(s,x,y+34,tone,2.6,5);
    return glow;
  }
};

/* {type:"bird-post"} 一座鳥架 */
function birdPostPart(room,d){
  const s=room.s,tone=BIRD_TONES[d.tone]?d.tone:"white",T=BIRD_TONES[tone],base=d.base??GROUND_Y,py=base-BIRD.perch,r=d.r??130;
  const bird=BirdLogic.make([d.x,py+4],[d.window.x,d.window.y+22],d.stay);
  BirdArt.stand(s,d.x,py,base,tone);
  const pane=BirdArt.window(s,d.window.x,d.window.y,tone);
  const im=BirdArt.bird(s,bird.x,bird.y).setDepth(7.4).setTint(tone==="blue"?0xa9cbff:0xffffff),mailGlow=s.add.image(0,0,"dress-glow").setBlendMode(Phaser.BlendModes.ADD).setTint(0xffd45a).setDisplaySize(54,54).setDepth(7.45).setVisible(false);
  /* 等鳥的範圍：地上兩盞小燈，人站進去才亮 */
  const block=(room.data.things||[]).find(t=>t.type==="bird-gate"&&t.id===d.gate);
  const lamps=[-r,r].map(dx=>{
    if(block&&Math.abs(block.x-d.x-dx)<44)dx=block.x-d.x+(block.x<d.x?44:-44); /* 燈剛好在石門後面時挪到門外側，才看得到 */
    runBake(s,"bird-g-post",d.x+dx,base,[-4,-20,8,24],g=>g.fillStyle(0x0b0d18,1).fillRect(-3,-18,6,22)).setDepth(5.58);return BirdArt.orb(s,d.x+dx,base-24,tone,5.6,6)});
  const gate=()=>room.thing(d.gate),lit=()=>!!gate()?.slotLit(d.id),open=()=>!!gate()?.isOpen();
  const near=()=>!s.dead&&Math.abs(s.hero.x-d.x)<=r&&(d.base===undefined||s.hero.body.bottom<=base+4&&s.hero.body.bottom>base-240); /* 放在高台上的：人掉下去、或從下面跳上來碰一下，都不算在旁邊（從地面單跳最高只差 12，所以下緣抓得很緊；上緣放寬，站在台上原地跳、二段跳都還算） */
  let batch=0,crowAt=-1,left=bird.win[0]<d.x,told=false,ghost=null;
  const crows=()=>s.mobs.getChildren().filter(m=>m.active&&!m.getData("dead")&&m.getData("kind")==="raven");
  const mine=()=>crows().filter(m=>m.getData("birdPost")===d.id);
  const callCrows=()=>{
    if(!d.crows?.length||mine().length)return;
    const free=batch++||BirdPosts.paid.has(room.key+d.id); /* 只有第一批有獎勵：可以一直放鳥，不能拿來刷 */
    const from=900+room.things.filter(t=>t.type==="bird-post").findIndex(t=>t.id===d.id)*20;
    BirdPosts.paid.add(room.key+d.id);
    room.spawnAmbush(d.crows.map(m=>d.base===undefined?[...m]:[...m,false,{top:base-118}]),from,true); /* 鳥架在高台上：烏鴉也飛到那麼高 */
    for(const m of s.mobs.getChildren().slice(-d.crows.length)){m.setData("birdPost",d.id);if(free)m.setData("noReward",true)}
  };
  const lampsOn=on=>lamps.forEach(l=>l.setAlpha(on?1:.18));lampsOn(false);
  const glow=(x,y,size=1)=>s.fxRing(x,y,T.color,size);
  const part={r:62,above:190,y:py,bird,glowAt:[d.x,py-10],
    box:{left:d.x-26,right:d.x+26,top:py-36,bottom:base-30},
    get waiting(){return bird.state!=="perch"},
    mark:()=>open()||lit()?"seen":bird.state==="perch"?"new":"", /* 牠在路上時不冒符號：該做的是等，不是按 */
    use:()=>room.trigger(part,"use"),
    act(){
      if(open()){room.say0("信都送到了，信鳥在休息。");return}
      if(lit()){room.say0("這隻信鳥的回信已經收到了。");return}
      if(!BirdLogic.send(bird)){if(bird.state!=="seek")room.say0("信鳥還沒回來，在燈旁邊等牠。");return}
      playSfx("dove-coo");playSfx("dove-wing");crowAt=BIRD.crowGap;
      if(!told){told=true;room.say0("信鳥出發了！留在鳥架旁邊，等牠把回信帶回來。")}
    },
    /* 提示用：一隻淡淡的信鳥飛去窗口再飛回來，不會真的放鳥 */
    demo(){
      if(bird.state!=="perch"||ghost)return;
      const trip=BirdLogic.make(bird.from,bird.win,.4);BirdLogic.send(trip);
      ghost=BirdArt.bird(s,trip.x,trip.y).setDepth(8).setAlpha(.5).setTint(T.color);
      const tick=(time,dt)=>{
        const was=trip.x;BirdLogic.step(trip,Math.min(.1,dt/1000)*2.2,true,false);
        ghost.setPosition(trip.x,trip.y).setVisible(trip.state!=="in");BirdArt.pose(ghost,Math.floor(time/110)%2?"up":"down",trip.x<was);
        if(trip.got)stop();
      },stop=()=>{s.events.off("update",tick);s.events.off("shutdown",stop);ghost?.destroy();ghost=null};
      s.events.on("update",tick);s.events.once("shutdown",stop);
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
      else if(ev==="back"){playSfx("dove-coo",{rate:1.15});playSfx("dove-wing",{rate:1.1})}
      else if(ev==="scare"){playSfx("dove-coo",{rate:1.3});s.floatText(bird.x,bird.y-40,"嚇到了！",T.css,20);room.say0("烏鴉來搶信！把牠們打退，信鳥才飛得回來。")}
      else if(ev==="seek"){playSfx("dove-coo",{rate:.8});room.say0("信鳥回來了，可是找不到你！快回鳥架旁邊。")}
      else if(ev==="gone")room.say0("等不到人，信鳥把回信帶回去了。再放一次，這次等牠回來。");
      else if(ev==="got"){playCue("loot-get");glow(d.x,py-20,1.6);gate()?.receive(d.id,d.x,py-20,tone)}
      /* 圖跟著狀態走 */
      const st=bird.state,mail=["back","up","seek"].includes(st),fly=st!=="perch";
      pane.setAlpha(st==="in"?.85+Math.sin(time/60)*.15:.12+Math.sin(time/900+d.x)*.04);
      if(!fly)left=bird.win[0]<d.x;else if(Math.abs(bird.x-was)>.05)left=bird.x<was;
      im.setVisible(st!=="in").setPosition(bird.x,bird.y+(fly?Math.sin(time/110)*3:0));
      BirdArt.pose(im,fly?Math.floor(time/(st==="up"?70:130))%2?"up":"down":"perch",left);
      const F=BIRD_FRAME,leg=(F.leg[0]-F.feet[0])*F.scale;
      mailGlow.setVisible(mail).setPosition(im.x+(left?-leg:leg),im.y+(F.leg[1]-F.feet[1])*F.scale).setAlpha(.75+Math.sin(time/120)*.2);
      lampsOn(fly&&near());
      const foe=s.mobs.getChildren().some(m=>m.active&&!m.getData("dead")&&Math.abs(m.x-d.x)<240);
      part.box=fly||foe||lit()||open()?null:part.box||{left:d.x-26,right:d.x+26,top:py-36,bottom:base-30}; /* 旁邊有怪時只收「按上」：打怪不會誤放鳥 */
    }
  };
  return part;
}

/* {type:"bird-gate"} 石門：從地面砌到頂，關著的時候什麼型態都過不去 */
function birdGatePart(room,d){
  const s=room.s,G=GROUND_Y,half=26,got=new Set();
  let open=room.done(d.flag),art=null;
  const posts=room.data.things.filter(t=>t.type==="bird-post"&&t.gate===d.id),lights=new Map();
  const slot=(x,y,tone)=>{const o=BirdArt.orb(s,x,y,tone,6.56,9);return o.setAlpha(.32)};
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
      const all=got.size>=posts.length;
      if(all){ /* 先記下來：演到一半走掉也算解開 */
        for(const t of room.things)if(t.type==="bird-post"&&posts.some(p=>p.id===t.id))t.calm();
        room.solve(d.flag);
      }
      const light=lights.get(id),star=s.add.star(x,y,5,5,13,BIRD_TONES[tone].color).setDepth(12);
      s.tweens.add({targets:star,x:d.x,y:light?.y??G-150,angle:360,duration:520,ease:"Cubic.easeIn",onComplete:()=>{
        star.destroy();light?.setAlpha(1);s.fxRing(d.x,light?.y??G-150,BIRD_TONES[tone].color,1.2);
        if(!all){room.say0("收到一封回信！石門上亮了一盞，還差一封。");playCue("save-chime",1.1);return}
        raise();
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
