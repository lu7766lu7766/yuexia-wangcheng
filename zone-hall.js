"use strict";
/* v85 信使大廳：牆上的送信管。盤面與規則在 puzzle-pipes.js，這裡只有畫面、房間資料和分區註冊。
   框架在 zone-puzzle.js（解謎房）與 zone-guard.js（守衛房）。目前做好第 2、4 房與守衛房，其餘房間只先佔格（built:false）。 */
const HALL_ART="assets/hd85/";
const HALL_TEX={
  "h-bg-pipe":HALL_ART+"bg-hall-pipe.webp","h-bg-main":HALL_ART+"bg-hall-main.webp",
  "h-door":"assets/hd82/door-stone.webp",
  ...Object.fromEntries(["ball-green","ball-gold","pipe-straight","pipe-bend","pipe-end","wheel","handle","pointer",
    "send-desk","counter","counter-bell","reply-box","reply-box-open","reset-bell"].map(n=>["h-"+n,HALL_ART+n+".webp"]))
};
/* 遊戲內顯示寬高：一律用這張表，圖檔之後換解析度（2 倍圖）也不用改程式 */
const HALL_SIZE={"ball-green":[28,28],"ball-gold":[28,28],"pipe-straight":[64,28],"pipe-bend":[64,64],"pipe-end":[40,40],
  wheel:[80,80],handle:[64,80],pointer:[40,40],"send-desk":[120,130],counter:[150,110],"counter-bell":[44,50],
  "reply-box":[120,140],"reply-box-open":[120,140],"reset-bell":[56,110]};
/* 原本要看的四樣東西，改由房間本身體驗：第一次做到就記一條線索，守衛戰結算再列一次 */
const HALL_NOTES=["寫信台：先開口要","送信筒：信從我們這裡出發","遠方櫃台：收到信才開始找","回信匣：東西跟著回信回來"];
function hallNote(i){const t="信使大廳・"+HALL_NOTES[i];if(!S.clues.includes(t)){S.clues.push(t);save();renderClues()}}

/* ===== 送信管的畫面 ===== */
const PIPE_DIR={n:[0,-1],e:[1,0],s:[0,1],w:[-1,0]},PIPE_OPP={n:"s",e:"w",s:"n",w:"e"},PIPE_ALL="nesw";
const pipeSpin=(ports,k)=>[...ports].map(p=>PIPE_ALL[(PIPE_ALL.indexOf(p)+k)%4]).join("");
/* 圖的原始方向轉幾個 90 度會等於這組管口 */
const pipeQuarter=(base,ports)=>{const want=[...ports].sort().join("");return [0,1,2,3].find(k=>[...pipeSpin(base,k)].sort().join("")===want)??0};

function hallPipeView(room,state,d){
  const s=room.s,data=PuzzlePipes.rooms[d.board],off=d.offset,B=GROUND_Y+4,calm=()=>s.fxReduced;
  const tiles=data.board.flat().filter(Boolean),cell=(x,y)=>data.board[y]?.[x]||null;
  const at=t=>[t.displayX+off,t.displayY],radius=t=>t.port?16:32;
  const angleOf=(t,st)=>st.turns[data.wheels.indexOf(t.id)];
  const portsNow=(t,st)=>t.port||(t.turns?t.stops?t.stops[angleOf(t,st)]:pipeSpin(t.ports,angleOf(t,st)):t.lanes?t.lanes.join(""):t.ports);
  const portsEver=t=>t.port||(t.turns?t.stops?t.stops.join(""):PIPE_ALL:t.lanes?t.lanes.join(""):t.ports);
  const size=key=>HALL_SIZE[key.slice(2)];
  const fit=(im,key)=>im.setDisplaySize(...size(key));
  const img=(key,x,y,depth)=>fit(s.add.image(x,y,s.textures.exists(key)?key:zoneStandIn(s,32,32)).setDepth(depth),key);
  const stand=(key,x,depth,base=B)=>img(key,x,base,depth).setOrigin(.5,1); /* 立在地上（或台面上）的東西 */
  const sinkOf=action=>data.tiles[data.trips.find(t=>t.action===action)?.to];
  const sourceOf=action=>data.tiles[data.trips.find(t=>t.action===action)?.from];

  /* 兩格之間的管子：同一排走橫、直、橫；上下排走直、橫、直 */
  function route(a,dir,b){
    const [dx,dy]=PIPE_DIR[dir],[px,py]=at(a),[qx,qy]=at(b),ra=radius(a),rb=radius(b);
    const from=[px+dx*ra,py+dy*ra],to=[qx-dx*rb,qy-dy*rb];
    if(dx){if(Math.abs(from[1]-to[1])<1)return [from,to];const mx=(from[0]+to[0])/2;return [from,[mx,from[1]],[mx,to[1]],to]}
    if(Math.abs(from[0]-to[0])<1)return [from,to];const my=(from[1]+to[1])/2;return [from,[from[0],my],[to[0],my],to];
  }
  /* 轉角：把直管的橫切面沿 90 度圓弧一片片貼成彎管，粗細、花紋跟直管一樣（半徑不同各做一張） */
  function elbowKey(r){
    const [,thick]=HALL_SIZE["pipe-straight"],half=thick/2,size=Math.ceil(r+half),key="h-elbow-"+Math.round(r);
    if(s.textures.exists(key))return key;
    const src=s.textures.get("h-pipe-straight").getSourceImage(),W=src.width,H=src.height,
      tex=s.textures.createCanvas(key,size*2,size*2),g=tex.getContext();
    g.scale(2,2);
    /* 橫切面要沿半徑方向放：直管圖先轉 90 度再繞圓心貼 */
    const band=(angle,sx,sw,w)=>{g.save();g.rotate(angle);g.translate(r,0);g.rotate(Math.PI/2);g.drawImage(src,sx,0,sw,H,-w/2,-half,w,thick);g.restore()};
    const steps=24,w=(r+half)*Math.PI/2/steps+1;
    for(let k=0;k<=steps;k++)band(Math.PI/2*k/steps,W*.3+(k%8)*W*.04,W*.04,w);
    for(const angle of [0,Math.PI/2])band(angle,0,W*.09,4); /* 兩端的銅箍 */
    tex.refresh();return key;
  }
  function elbow(p0,p1,p2,r){
    const unit=(a,b)=>{const n=Math.hypot(b[0]-a[0],b[1]-a[1]);return [(b[0]-a[0])/n,(b[1]-a[1])/n]};
    const i=unit(p0,p1),o=unit(p1,p2),cx=p1[0]-i[0]*r+o[0]*r,cy=p1[1]-i[1]*r+o[1]*r;
    const from=Math.atan2(-o[1],-o[0]),turn=Phaser.Math.Angle.Wrap(Math.atan2(i[1],i[0])-from);
    return s.add.image(cx,cy,elbowKey(r)).setOrigin(0,0).setScale(.5).setRotation(turn>0?from:from+turn).setDepth(3.7);
  }
  /* 固定管：只要轉得到就有一段真的管子，沒接上的是暗的 */
  const links=[];
  for(const a of tiles)for(const dir of ["e","s"]){
    const [dx,dy]=PIPE_DIR[dir],b=cell(a.x+dx,a.y+dy);
    if(!b||!portsEver(a).includes(dir)||!portsEver(b).includes(PIPE_OPP[dir]))continue;
    const pts=route(a,dir,b),parts=[];
    /* 每個轉角的圓弧半徑：兩個轉角共用的短管各分一半 */
    const span=i=>Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]);
    const bend=pts.map((_,i)=>{
      if(!i||i===pts.length-1)return 0;
      return Math.min(14,i>1?span(i)/2:14,i<pts.length-2?span(i+1)/2:14);
    });
    for(let i=1;i<pts.length;i++){
      const [x1,y1]=pts[i-1],[x2,y2]=pts[i],full=span(i);if(full<1)continue;
      const ux=(x2-x1)/full,uy=(y2-y1)/full,len=full-bend[i-1]-bend[i];if(len<1)continue;
      const mid=bend[i-1]+len/2,[,thick]=HALL_SIZE["pipe-straight"],
        tex=s.textures.exists("h-pipe-straight")&&s.textures.get("h-pipe-straight").getSourceImage();
      const seg=tex?s.add.tileSprite(x1+ux*mid,y1+uy*mid,len,thick,"h-pipe-straight").setTileScale(thick/tex.height)
        :s.add.rectangle(x1+ux*mid,y1+uy*mid,len,20,0x2f6f66);
      parts.push(seg.setDepth(3.6).setAngle(Math.abs(uy)>.5?90:0));
    }
    for(let i=1;i<pts.length-1;i++)if(bend[i]>0&&s.textures.exists("h-pipe-straight"))parts.push(elbow(pts[i-1],pts[i],pts[i+1],bend[i]));
    /* 接通時管子裡有一道光 */
    const core=[];
    for(let i=1;i<pts.length;i++){
      const [x1,y1]=pts[i-1],[x2,y2]=pts[i],full=span(i)||1,ux=(x2-x1)/full,uy=(y2-y1)/full,r0=bend[i-1],r1=bend[i];
      core.push({x:x1+ux*r0,y:y1+uy*r0},{x:x2-ux*r1,y:y2-uy*r1});
      if(r1){const [x3,y3]=pts[i+1],n=span(i+1),vx=(x3-x2)/n,vy=(y3-y2)/n;
        for(let k=1;k<6;k++){const t=k/6,m=1-t;core.push({x:m*m*(x2-ux*r1)+2*m*t*x2+t*t*(x2+vx*r1),y:m*m*(y2-uy*r1)+2*m*t*y2+t*t*(y2+vy*r1)})}}
    }
    const glow=s.add.graphics().setDepth(3.75).setBlendMode(Phaser.BlendModes.ADD);
    glow.lineStyle(11,0x1f9c78,.3).strokePoints(core);glow.lineStyle(3,0x8dffd6,.75).strokePoints(core);
    links.push({a,b,dir,parts,glow});
  }
  function light(st){
    for(const L of links){
      const on=portsNow(L.a,st).includes(L.dir)&&portsNow(L.b,st).includes(PIPE_OPP[L.dir]);
      L.on=on;for(const p of L.parts){p.setAlpha(on?1:.8);if(p.type!=="Rectangle"){if(on)p.clearTint();else p.setTint(0x74868f)}}
      L.glow.setVisible(on);
    }
  }

  /* 每一格上的東西：轉輪（圓盤＋管）、固定彎頭、管口 */
  const wheels={},handles={};
  for(const t of tiles){
    const [x,y]=at(t);
    if(t.port){
      img("h-pipe-end",x,y,4.2);
      const gold=t===sourceOf("ring"),green=t===sourceOf("send");
      s.add.graphics().setDepth(4.3).lineStyle(3,green?0x80e4af:gold?0xffd177:0xcbdbe1,.95).strokeCircle(x,y,20);
      continue;
    }
    if(t.turns)img("h-wheel",x,y,3.5); /* 圓盤墊在固定管下面：接進來的管頭看得到，缺口才明顯 */
    const ports=portsNow(t,state),straight=ports.length===2&&PIPE_OPP[ports[0]]===ports[1];
    const piece=img(straight?"h-pipe-straight":"h-pipe-bend",x,y,4);
    piece.setAngle(90*pipeQuarter(straight?"ew":"ws",ports));
    if(t.turns)wheels[t.id]={t,piece,k:pipeQuarter(straight?"ew":"ws",ports)};
  }
  light(state);

  /* 地面把手與指針：指針畫的就是轉輪現在的兩個管口 */
  for(const id of data.wheels){
    const t=data.tiles[id],x=t.px+off,ports=portsNow(t,state);
    s.add.ellipse(x,B+1,60,10,0x000000,.4).setDepth(3);
    const post=stand("h-handle",x,6.4);
    const pointer=img("h-pointer",x,B-104,6.5).setAngle(90*pipeQuarter("ne",ports));
    handles[id]={post,pointer,x,k:pipeQuarter("ne",ports),scale:post.scaleY};
  }

  /* 寄件台、櫃台與鈴、回信匣、歸位鈴 */
  const desk=sourceOf("send"),counterSink=sinkOf("send"),boxSink=sinkOf("ring");
  const deskX=desk.px+off,[counterX]=at(counterSink),resetX=248;
  const shade=(x,w)=>s.add.ellipse(x,B+1,w,12,0x000000,.4).setDepth(3);
  shade(deskX,110);stand("h-send-desk",deskX,6.2);room.plate(deskX,GROUND_Y+6,"寄件台");
  shade(counterX,140);stand("h-counter",counterX,6.2);room.plate(counterX,GROUND_Y+6,sourceOf("ring")?"櫃台・鈴":"櫃台");
  const bellX=counterX-46,bell=stand("h-counter-bell",bellX,6.3,B-58); /* 鈴擺在台面左邊 */
  shade(resetX,56);stand("h-reset-bell",resetX,6.4);room.plate(resetX,GROUND_Y+6,"歸位鈴");
  let replyBox=null;
  if(boxSink){
    const [x,y]=at(boxSink);replyBox=img("h-reply-box",x,y+16,5);
    room.plate(x,y+80,"回信匣");
  }
  const openBox=()=>{if(replyBox&&s.textures.exists("h-reply-box-open"))fit(replyBox.setTexture("h-reply-box-open"),"h-reply-box-open")};
  if(PuzzlePipes.solved(state))openBox();

  const ringBell=(word)=>{
    zoneSfx("desk-bell");s.fxRing(bellX,B-84,0xffe694,1);
    if(word)s.floatText(counterX,B-150,word,"#ffe694",24,false,"rgba(10,12,28,.88)");
    s.tweens.add({targets:bell,angle:{from:-14,to:14},duration:80,yoyo:true,repeat:3,onComplete:()=>bell.setAngle(0)});
  };

  /* ---------- 球走的路 ---------- */
  /* 邏輯給的格子路徑 → 畫面上的折線；marks＝每進一格的累積長度 */
  function polyline(run){
    const pts=[],marks=[];let len=0,prev=null,prevExit=null;
    const add=p=>{const q=pts[pts.length-1];if(q){const step=Math.hypot(p[0]-q[0],p[1]-q[1]);if(step<.5)return;len+=step}pts.push(p)};
    for(const f of run.path){
      const t=cell(f.x,f.y),c=at(t),r=radius(t),edge=side=>[c[0]+PIPE_DIR[side][0]*r,c[1]+PIPE_DIR[side][1]*r];
      if(prev)for(const p of route(prev,prevExit,t))add(p);
      if(!prev){add(c);add(edge(f.exit))}
      else if(f.exit){ /* 彎管裡走弧線 */
        const a=edge(f.enter),b=edge(f.exit);
        for(let i=1;i<=6;i++){const k=i/6,m=1-k;add([m*m*a[0]+2*m*k*c[0]+k*k*b[0],m*m*a[1]+2*m*k*c[1]+k*k*b[1]])}
      }else add(c);
      marks.push(len);prev=t;prevExit=f.exit;
    }
    let drop=null;
    if(run.stop.status==="drop"&&run.stop.port){
      const {x,y,side}=run.stop.port,t=cell(x,y),c=at(t),r=radius(t),[dx,dy]=PIPE_DIR[side],n=cell(x+dx,y+dy);
      /* 接得到隔壁的固定管就滾到管子盡頭才掉：缺口看得見的地方在隔壁那一端 */
      if(n&&links.some(L=>(L.a===t&&L.b===n)||(L.a===n&&L.b===t)))for(const p of route(t,side,n))add(p);
      else add([c[0]+dx*(r+18),c[1]+dy*(r+18)]);
      const end=pts[pts.length-1];drop={port:end,from:end};
    }
    return {pts,len,marks,drop};
  }
  const pointAt=(pts,v)=>{
    for(let i=1;i<pts.length;i++){
      const step=Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]);
      if(v<=step||i===pts.length-1){const k=step?Math.min(1,v/step):1;return [Phaser.Math.Linear(pts[i-1][0],pts[i][0],k),Phaser.Math.Linear(pts[i-1][1],pts[i][1],k)]}
      v-=step;
    }
    return pts[0];
  };
  let flying=null,left=null,ringAt=0;
  const clearLeft=()=>{if(!left)return;for(const o of left){s.tweens.killTweensOf(o);o.destroy()}left=null};
  const orb=(gold,x,y)=>{
    const ball=img(gold?"h-ball-gold":"h-ball-green",x,y,8.7);
    const glow=s.add.image(x,y,"dress-glow").setBlendMode(Phaser.BlendModes.ADD).setTint(gold?0xffc14a:0x54e08a).setScale(1.7).setDepth(8.6);
    return {ball,glow,place:(px,py)=>{ball.setPosition(px,py);glow.setPosition(px,py)},destroy:()=>{ball.destroy();glow.destroy()}};
  };
  const HOP=260,FALL=340;
  function play(run){
    clearLeft();
    const line=polyline(run),gold=run.ball==="gold",from=gold?[counterX,B-118]:[deskX,B-112],o=orb(gold,...from);
    const travel=Math.min(2300,run.durationMs);
    flying=o;
    zoneSfx("ball-send");s.fxSpark(from[0],from[1],1,gold?0xffd177:0x80e4af);
    let passed=0;
    const roll=()=>{zoneSfx("ball-roll");s.tweens.addCounter({from:0,to:line.len,duration:travel,onUpdate:tw=>{
      const v=tw.getValue();o.place(...pointAt(line.pts,v));
      while(passed<line.marks.length&&v>=line.marks[passed]){if(passed)playCue("ui-click",1.5+passed*.05);passed++}
    },onComplete:()=>{
      if(!line.drop)return;
      const [x]=line.drop.from;
      s.tweens.add({targets:[o.ball,o.glow],y:GROUND_Y-12,duration:FALL,ease:"Quad.In",onComplete:()=>{zoneSfx("ball-drop");s.fxDust(x,GROUND_Y+2,.9,.6)}});
    }})};
    s.tweens.addCounter({from:0,to:1,duration:HOP,onUpdate:tw=>{
      const k=tw.getValue(),to=line.pts[0];o.place(Phaser.Math.Linear(from[0],to[0],k),Phaser.Math.Linear(from[1],to[1],k)-60*4*k*(1-k));
    },onComplete:roll});
    return HOP+travel+(line.drop?FALL:0);
  }
  /* 球到站／掉出來之後 */
  function done(run){
    const o=flying;flying=null;s.cameras.main.startFollow(s.hero,false,.08,.08);
    if(!o)return;
    const status=run.stop.status;
    if(status==="arrived"){
      o.destroy();
      if(run.ball==="green"){
        const [x,y]=at(counterSink);s.fxSpark(x,y,1.3,0x80e4af);ringBell("叮！信到了");hallNote(0);hallNote(1);hallNote(2);
      }else{
        const [x,y]=at(boxSink);openBox();s.fxSpark(x,y,1.3,0xffd177);zoneSfx("reply-in");hallNote(3);
        s.floatText(x,y-40,"✉ 回信到了","#ffe694",24,false,"rgba(10,12,28,.88)");
      }
      return;
    }
    playCue("quiz-wrong");
    if(status==="drop"){
      const line=polyline(run),[px,py]=line.drop.port;
      s.fxSmoke(px,py,1.2);
      /* 球留在地上發亮，掉出來的那個管口打上紅圈，一看就知道是哪一節 */
      const ring=s.add.graphics().setDepth(4.6);ring.lineStyle(4,0xff7a5c,1).strokeCircle(px,py,19);
      const arrow=s.add.text(px,py+34,"▼",{fontFamily:FLOAT_FONT,fontSize:"22px",color:"#ff9a7a",stroke:"#2e050b",strokeThickness:5}).setOrigin(.5).setDepth(8.8);
      if(!calm())s.tweens.add({targets:[ring,arrow],alpha:.35,duration:420,yoyo:true,repeat:-1});
      left=[o.ball,o.glow,ring,arrow];
      room.say0("球從打紅圈的管口掉出來了。看看那一節接到哪裡。");
    }else{
      left=[o.ball,o.glow];
      room.say0(status==="loop"?"球在管子裡繞圈圈，出不來。":"信跑到別的地方去了，這不是它要去的管口。");
    }
  }

  return {
    control(a,thing){
      const x=thing.x,why=text=>st=>PuzzlePipes.solved(st)?"這一段已經接好了。":typeof text==="function"?text(st):text;
      if(a.startsWith("turn:"))return {glowAt:[x,B-60],why:why("現在轉不動。")};
      if(a==="send")return {glowAt:[x,B-70],why:why("綠球已經到櫃台了，接下來換回信。")};
      if(a==="ring")return {glowAt:[x,B-90],why:why(st=>st.step?"現在搖不動。":"櫃台還沒收到信，搖鈴也沒有東西可以回。")};
      return {glowAt:[x,B-64],why:()=>"沒有掉出來的球，不用歸位。"};
    },
    change(a,before,after){
      if(a.startsWith("turn:")){
        const id=a.slice(5),w=wheels[id],h=handles[id],t=data.tiles[id];
        const delta=((pipeQuarter("ne",portsNow(t,after))-pipeQuarter("ne",portsNow(t,before))+4)%4)*90;
        zoneSfx("pipe-turn");
        for(const o of [w.piece,h.pointer]){s.tweens.killTweensOf(o);o.setAngle(o===w.piece?90*pipeQuarter("ws",portsNow(t,before)):90*pipeQuarter("ne",portsNow(t,before)));
          s.tweens.add({targets:o,angle:o.angle+delta,duration:220,ease:"Back.Out"})}
        s.tweens.add({targets:h.post,scaleY:{from:h.scale*.9,to:h.scale},duration:180});
        light(after);
      }else if(a==="reset"){
        clearLeft();zoneSfx("room-reset");s.fxRing(resetX,B-70,0xffe27a,1.1);
      }
    },
    play,done,
    solved:openBox,
    /* 提示第三段：把下一步做給你看（半透明，不會真的動到機關） */
    demo(a,st){
      if(a.startsWith("turn:")){
        const id=a.slice(5),t=data.tiles[id],next=PuzzlePipes.apply(st,a),[x,y]=at(t);
        const ghost=img("h-pipe-bend",x,y,4.5).setDisplaySize(64,64).setAngle(90*pipeQuarter("ws",portsNow(t,next))).setTint(0xffe694).setAlpha(0);
        s.tweens.add({targets:ghost,alpha:.9,duration:420,yoyo:true,repeat:2,hold:200,onComplete:()=>ghost.destroy()});
      }else if(a==="send"||a==="ring"){
        const run=PuzzlePipes.apply(st,a).lastRun;if(!run)return;
        const line=polyline(run),o=orb(run.ball==="gold",...line.pts[0]);o.ball.setAlpha(.5);o.glow.setAlpha(.4);
        s.tweens.addCounter({from:0,to:line.len,duration:1500,onUpdate:tw=>o.place(...pointAt(line.pts,tw.getValue())),onComplete:o.destroy});
      }
    },
    update(time,dt,host){
      /* 球在跑的時候鏡頭跟著球（手機畫面比房間窄，不跟會看不到） */
      if(flying&&s.padR){
        const cam=s.cameras.main,max=Math.max(0,s.worldW+s.padR-1170);
        cam.stopFollow();cam.scrollX+=(Phaser.Math.Clamp(flying.ball.x-585,0,max)-cam.scrollX)*Math.min(1,dt/120);
      }
      const st=host.state;
      if(data.trips.length>1&&st.step===1&&!host.running&&!QuestUi.open&&time>ringAt){ringAt=time+2800;ringBell("叮叮！")}
    }
  };
}

/* 右邊的石門：這一間解開（或整區放行）才升上去 */
function hallDoorPart(room,d){
  const s=room.s,im=s.textures.exists("h-door")?s.add.image(d.x,GROUND_Y+6,"h-door").setOrigin(.5,1).setDisplaySize(104,GROUND_Y+12)
    :s.add.rectangle(d.x,GROUND_Y+6,88,GROUND_Y+12,0x3b4060).setOrigin(.5,1);
  im.setDepth(6.5);
  if(room.opened(d.flag))im.setVisible(false);
  room.walls.push({x:d.x,half:44,solid:true,on:()=>!room.opened(d.flag)});
  return {solved:(flag,now)=>{
    if(flag!==d.flag||!im.visible)return;
    if(now){im.setVisible(false);return}
    zoneSfx("gate-valve");s.fxShake(420,.004);
    s.tweens.add({targets:im,y:-12,duration:900,ease:"Quad.InOut",onComplete:()=>{im.setVisible(false);s.fxDust(d.x,GROUND_Y+2,1.6,.7)}});
  }};
}

/* ===== 房間 ===== */
/* offset＝盤面放進 1170 寬畫面時往右挪多少（手機右下按鍵從 x≈930 起，最右邊的把手要在它左邊） */
function hallPipeRoom(board,offset,text){
  const data=PuzzlePipes.rooms[board],key="hall-"+board;
  const ctl=(id,px,r)=>({type:"ctl",id,x:px+offset-(id==="ring"?46:0),...(r&&{r})}); /* 搖鈴站在鈴前面，不是櫃台正中 */
  const things=[{type:"puzzle",id:"next",logic:()=>PuzzlePipes,board,flag:key,view:hallPipeView,offset},
    ...data.wheels.map(id=>ctl("turn:"+id,data.tiles[id].px)),
    ...[...new Set(data.trips.map(t=>t.action))].map(a=>ctl(a,data.tiles[data.trips.find(t=>t.action===a).from].px)),
    {type:"ctl",id:"reset",x:248,r:46}, /* 歸位鈴固定放這裡：再左邊會被手機搖桿蓋住 */
    {type:"hall-door",id:"exit",x:1136,flag:key}];
  return {name:data.name,width:1170,bg:"h-bg-pipe",ledge:"brass",gaps:[],platforms:[],solve:key,hintBy:"信使長",
    doneGoal:"目標：往右走，進下一間",things,...text};
}

/* 需要的程式少一支就整區不註冊：信使大廳退回原本的房間，不會走進壞掉的地圖 */
if(typeof Castle!=="undefined"&&typeof PuzzlePipes!=="undefined"&&typeof ZONES!=="undefined"&&typeof zoneControlPart==="function"&&typeof guardData==="function"){
  Castle.registerPart("hall-door",hallDoorPart);
  Object.assign(ZONES.rooms,{
    "hall-2":hallPipeRoom(2,125,{
      goal:"目標：把信送到右邊的櫃台",
      intro:"牆上的管子能送信。按寄件台送出綠球，球從哪裡掉出來，哪裡就還沒接好。",
      doneText:"櫃台收到信了！右邊的石門開了。",
      hints:[
        {at:40,text:"綠球要從寄件台一路滾到櫃台。先送一次，看它從哪個管口掉出來。"},
        {at:80,text:"把手在轉輪正下方，指針畫的就是轉輪現在的兩個管口。",glow:"next"},
        {at:120,text:"看好了，下一步是這樣。",glow:"next",demo:"next"}]}),
    "hall-4":hallPipeRoom(4,115,{
      goal:()=>zoneWorld("pro-02").puzzle?.["hall-4"]?.step?"目標：接好回信的路，再搖櫃台鈴":"目標：先把信送到櫃台",
      intro:"去信和回信走同一組管子。寄件台送出綠球；櫃台收到信會響鈴，搖鈴才放回信。",
      doneText:"回信進匣子了！右邊的石門開了。",
      hints:[
        {at:45,text:"綠球和金球用同一組轉輪。先把綠球送到櫃台，再改接回信的路。"},
        {at:90,text:"亮起來的那一樣，先動它。",glow:"next"},
        {at:135,text:"看好了，下一步是這樣。",glow:"next",demo:"next"}]}),
    "hall-9":{name:"守衛房",width:1170,arena:true,bg:"h-bg-main",ledge:"brass",gaps:[],
      platforms:[{x1:185,x2:345,top:GROUND_Y-115},{x1:825,x2:985,top:GROUND_Y-115}],
      questData:hallGuardData,make:scene=>new GuardRoom(scene,hallGuardData(),"hall-9"),
      things:[{type:"door",id:"back",x:90}]} /* 進出位置用；門與偷信鬼由 GuardRoom 畫 */
  });

  const edge=(id,dir,to,at,extra)=>({id,dir,to,at,...extra});
  const grid=(x,y,w=1)=>({x,y,w,h:1});
  const cell=(name,g,extra)=>({name,grid:g,bg:"h-bg-pipe",ledge:"brass",built:!!ZONES.rooms[extra?.key],...extra});
  const rooms={
    "hall-1":["收發前廳",grid(-1,3)],"hall-2":["直管間",grid(0,3)],"hall-3":["鈴室",grid(1,3)],"hall-4":["借道",grid(2,3)],
    "hall-5":["暗管",grid(3,3)],"hall-6":["夾層郵道",grid(3,4)],"hall-7":["水車升降台",grid(2,4)],"hall-8":["總收發間",grid(0,4,2)],
    "hall-9":["守衛房",grid(-1,4),{kind:"guard",bg:"h-bg-main",bossId:"pro-02"}],"hall-10":["密室",grid(4,4),{kind:"secret"}]
  };
  Castle.registerZone("pro-02",{
    name:"信使大廳",prefix:"信使大廳",chapter:"pro",stageId:"pro-02",gateKey:"信使大廳",legacyDefaultOpen:true,built:true,
    start:"hall-2",fallback:"trunk-hall",bgm:"search",
    shorts:["hall-short"],
    solved:["hall-2","hall-3","hall-4","hall-5","hall-ambush","hall-pipe","hall-7","hall-8"],
    textures:HALL_TEX,
    rooms:Object.fromEntries(Object.entries(rooms).map(([key,[name,g,extra]])=>[key,cell(name,g,{...extra,key})])),
    openings:{
      /* 主幹、城門守衛廳和大廳的方格不相鄰：先用大廳這一側的單向門，主幹那邊要補回程開口 */
      "hall-1":[edge("to-hall2","right","hall-2","to-hall1"),edge("to-trunk","up","trunk-hall","",{kind:"door",oneWay:true}),
        edge("to-square","left","square","",{kind:"door",oneWay:true}),edge("to-guard","down","hall-9","to-hall1",{kind:"door",need:"hall-8"})],
      "hall-2":[edge("to-hall1","left","hall-1","to-hall2"),edge("to-hall3","right","hall-3","to-hall2",{need:"hall-2"})],
      "hall-3":[edge("to-hall2","left","hall-2","to-hall3"),edge("to-hall4","right","hall-4","to-hall3",{need:"hall-3"})],
      "hall-4":[edge("to-hall3","left","hall-3","to-hall4"),edge("to-hall5","right","hall-5","to-hall4",{need:"hall-4"})],
      "hall-5":[edge("to-hall4","left","hall-4","to-hall5"),edge("to-hall6","down","hall-6","to-hall5",{kind:"door",need:"hall-5"})],
      "hall-6":[edge("to-hall5","up","hall-5","to-hall6",{kind:"door"}),edge("to-hall7","left","hall-7","to-hall6",{need:"hall-ambush"}),
        edge("to-secret","right","hall-10","to-hall6",{ability:"mist"})],
      "hall-7":[edge("to-hall6","right","hall-6","to-hall7"),edge("to-hall8","left","hall-8","to-hall7",{need:"hall-7"})],
      "hall-8":[edge("to-hall7","right","hall-7","to-hall8"),edge("to-guard","left","hall-9","to-hall8",{need:"hall-8"}),
        edge("short-hall","up","trunk-hall","",{kind:"door",oneWay:true,short:"hall-short"})],
      "hall-9":[edge("to-hall8","right","hall-8","to-guard"),edge("to-hall1","up","hall-1","to-guard",{kind:"door"})],
      "hall-10":[edge("to-hall6","left","hall-6","to-secret")]
    },
    extra:{
      /* 舊存檔已經點亮信使大廳的：守衛房和所有房間直接走得進去，機關可自由玩 */
      free:()=>Array.isArray(S.lit)&&S.lit.includes("pro-02"),
      /* 從地圖或房門進大廳：考驗過了還沒打贏就直接去守衛房，否則回上次離開的房間 */
      enter(){
        const z=Castle.zone("pro-02"),here=[Castle.world().room,zoneWorld("pro-02").here].find(k=>z.rooms[k]?.built);
        const key=questState("pro-02").pass&&!S.lit.includes("pro-02")?"hall-9":here||z.start;
        Zones.enter(key,key==="hall-9"?"back":"");
      }
    }
  });
}

/* 守衛是 v73 原本的偷信鬼：題目、招式、數值都沿用 quest-rooms.js，只換場地和幾句跟「四樣東西」有關的話 */
function hallGuardData(){
  return guardData("pro-02",{platforms:ZONES.rooms["hall-9"].platforms,
    talk:{exit:"回大廳",tipAsk:"走近偷信鬼，頭上出現符號就按上。",tipPass:"考驗已通過：走近偷信鬼按上，直接開戰。",
      tipWon:"信袋拿回來了。想再挑戰，走近按上就行。",retry:"再想一想",goalAsk:"目標：接受偷信鬼的考驗",goalFight:"目標：迎戰偷信鬼"},
    guard:{bg:"h-bg-main",exit:["hall-2",""],after:["回大廳看看","hall-2",""],notes:HALL_NOTES}});
}
