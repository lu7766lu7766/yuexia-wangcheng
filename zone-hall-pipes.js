"use strict";
/* v85 信使大廳的送信管畫面：牆上的管子、把手、球，以及各房自己的東西（暗管牆與小窗、水車、管閘、缺槽）。
   盤面與規則全在 puzzle-pipes.js；座標＝遊戲畫面座標。房間資料在 zone-hall.js。 */
const HALL_ART="assets/hd85/";
const HALL_TEX={
  "h-bg-pipe":HALL_ART+"bg-hall-pipe.webp","h-bg-main":HALL_ART+"bg-hall-main.webp","h-bg-front":HALL_ART+"bg-hall-front.webp",
  "h-bg-bridge":"assets/hd82/bg-bridge.webp","h-bg-water":"assets/hd82/bg-water.webp","h-bg-tower":"assets/hd82/bg-tower.webp", /* 跑圖房 */
  ...Object.fromEntries(["","-down"].map(n=>["h-lamp"+n,"assets/hd83/chandelier"+n+".webp"])),
  "h-door":"assets/hd82/door-stone.webp","h-npc":"assets/hd73/hall-npc.webp",
  "z-chest-shut":"assets/hd83/chest-shut.webp","z-chest-open":"assets/hd83/chest-open.webp", /* 寶箱零件用的兩張（z- 開頭的退場時不另外丟） */
  ...Object.fromEntries(["ball-green","ball-gold","pipe-straight","pipe-bend","pipe-end","wheel","handle","pointer",
    "send-desk","counter","counter-bell","reply-box","reply-box-open","reset-bell","hatch","hatch-open","lost-pipe","nest",
    "peep-window","peep-window-lit","shelf-up","shelf-down","slot-empty","waterwheel","dark-wall"].map(n=>["h-"+n,HALL_ART+n+".webp"])),
  "h-fence":"assets/hd82/fence-iron.webp" /* 第 8 房的鐵柵：用主幹那張鐵欄杆 */
};
/* 遊戲內顯示寬高：一律用這張表，圖檔之後換解析度（2 倍圖）也不用改程式 */
const HALL_SIZE={"ball-green":[28,28],"ball-gold":[28,28],"pipe-straight":[64,28],"pipe-bend":[64,64],"pipe-end":[40,40],
  wheel:[80,80],handle:[64,80],pointer:[40,40],"send-desk":[120,130],counter:[150,110],"counter-bell":[44,50],
  "reply-box":[96,112],"reply-box-open":[96,112],"reset-bell":[56,110],hatch:[52,52],"hatch-open":[52,52],"lost-pipe":[72,40],
  "peep-window":[60,60],"peep-window-lit":[60,60],"slot-empty":[72,72],waterwheel:[124,124]};
/* 窗框刻紋：W1＝三角、W2＝方、W3＝菱；同一個刻紋刻在對應把手上 */
const HALL_MARKS={W1:["triangle","△"],W2:["square","□"],W3:["diamond","◇"]};

/* 原本要看的四樣東西，改由房間本身體驗：第一次做到就記一條線索，守衛戰結算再列一次 */
const HALL_NOTES=["寫信台：先開口要","送信筒：信從我們這裡出發","遠方櫃台：收到信才開始找","回信匣：東西跟著回信回來"];
function hallNote(i){const t="信使大廳・"+HALL_NOTES[i];if(!S.clues.includes(t)){S.clues.push(t);save();renderClues()}}

/* ===== 送信管的畫面 ===== */
const PIPE_DIR={n:[0,-1],e:[1,0],s:[0,1],w:[-1,0]},PIPE_OPP={n:"s",e:"w",s:"n",w:"e"},PIPE_ALL="nesw";
const pipeSpin=(ports,k)=>[...ports].map(p=>PIPE_ALL[(PIPE_ALL.indexOf(p)+k)%4]).join("");
/* 圖的原始方向轉幾個 90 度會等於這組管口 */
const pipeQuarter=(base,ports)=>{const want=[...ports].sort().join("");return [0,1,2,3].find(k=>[...pipeSpin(base,k)].sort().join("")===want)??0};

/* cfg（寫在房間的 puzzle 機關上）：
   counters:[{sink,x,bell,base,label,bellLabel}] 櫃台位置；dark:{x1,x2,y1,y2} 暗管外牆；
   mirror:true 整間左右翻面；grate:x 地面管閘；lift:true 升降台（地面部分在 hallLiftPart） */
function hallPipeView(room,state,cfg){
  const s=room.s,data=PuzzlePipes.rooms[cfg.board],B=GROUND_Y+4,calm=()=>s.fxReduced;
  const tiles=data.board.flat().filter(Boolean),cell=(x,y)=>data.board[y]?.[x]||null;
  /* 邏輯的管口方向 → 畫面方向（第 8 房左右翻面） */
  const scr=cfg.mirror?p=>p==="e"?"w":p==="w"?"e":p:p=>p;
  const scrAll=ports=>[...ports].map(scr).join("");
  const at=t=>[t.displayX,t.displayY],radius=t=>t.port?16:32;
  const gateOpen=st=>st.room===8&&st.step>=2;
  const angleOf=(t,st)=>st.turns[data.wheels.indexOf(t.id)];
  /* 這一格現在有哪幾組管路（邏輯方向） */
  const lanesOf=(t,st)=>{
    if(t.port)return [t.port];
    if(t.turns)return [t.stops?t.stops[angleOf(t,st)]:pipeSpin(t.ports,angleOf(t,st))];
    const open=gateOpen(st);
    if(open&&t.gate)return [...t.lanes,t.gate];
    if(open&&t.openLanes)return t.openLanes;
    return t.lanes||[t.ports];
  };
  const portsNow=(t,st)=>t.missing&&!st.installed?"":lanesOf(t,st).join("");
  const portsEver=t=>t.port||(t.turns?t.stops?t.stops.join(""):PIPE_ALL:[...(t.lanes||[t.ports]),...(t.openLanes||[]),t.gate||""].join(""));
  const size=key=>HALL_SIZE[key.slice(2)];
  const fit=(im,key)=>im.setDisplaySize(...size(key));
  const img=(key,x,y,depth)=>fit(s.add.image(x,y,s.textures.exists(key)?key:zoneStandIn(s,32,32)).setDepth(depth),key);
  const stand=(key,x,depth,base=B)=>img(key,x,base,depth).setOrigin(.5,1); /* 立在地上（或台面上）的東西 */
  const shade=(x,w,base=B)=>s.add.ellipse(x,base+1,w,12,0x000000,.4).setDepth(3);
  /* 窗框與把手上的刻紋：暗底金邊牌＋粗線，兩邊畫法完全一樣，一眼對得上 */
  const marks={};
  const markBadge=(name,x,y,depth)=>{
    const g=s.add.graphics().setDepth(depth).setPosition(x,y);
    g.fillStyle(0x080a16,.96).fillCircle(0,0,18).lineStyle(2.5,0xd9b45a,1).strokeCircle(0,0,18);
    g.lineStyle(4,0xfff0b0,1);
    const shape=HALL_MARKS[name][0];
    if(shape==="square")g.strokeRect(-8,-8,16,16);
    else if(shape==="triangle")g.strokePoints([{x:0,y:-10},{x:10,y:7},{x:-10,y:7}],true,true);
    else g.strokePoints([{x:0,y:-11},{x:10,y:0},{x:0,y:11},{x:-10,y:0}],true,true);
    (marks[name]||=[]).push(g);return g;
  };
  const straight=ports=>ports.length===2&&PIPE_OPP[ports[0]]===ports[1];
  /* 一段彎管或直管（ports 是畫面方向的兩個管口） */
  const pieceKey=ports=>straight(ports)?"h-pipe-straight":"h-pipe-bend";
  const pieceAngle=ports=>90*pipeQuarter(straight(ports)?"ew":"ws",ports);
  const piece=(ports,x,y,depth=4)=>img(pieceKey(ports),x,y,depth).setAngle(pieceAngle(ports));

  let current=state; /* 最新盤面：牆（管閘）每幀要問 */
  /* 兩格之間的管子：同一排走橫、直、橫；上下排走直、橫、直。dir 是邏輯方向 */
  function route(a,dir,b){
    const [dx,dy]=PIPE_DIR[scr(dir)],[px,py]=at(a),[qx,qy]=at(b),ra=radius(a),rb=radius(b);
    const from=[px+dx*ra,py+dy*ra],to=[qx-dx*rb,qy-dy*rb];
    if(dx){if(Math.abs(from[1]-to[1])<1)return [from,to];const mx=(from[0]+to[0])/2;return [from,[mx,from[1]],[mx,to[1]],to]}
    if(Math.abs(from[0]-to[0])<1)return [from,to];const my=(from[1]+to[1])/2;return [from,[from[0],my],[to[0],my],to];
  }
  /* 轉角：把直管的橫切面沿 90 度圓弧一片片貼成彎管，粗細、花紋跟直管一樣（半徑不同各做一張） */
  function elbowKey(r){
    const [,thick]=HALL_SIZE["pipe-straight"],half=thick/2,px=Math.ceil(r+half),key="h-elbow-"+Math.round(r);
    if(s.textures.exists(key))return key;
    const src=s.textures.get("h-pipe-straight").getSourceImage(),W=src.width,H=src.height,
      tex=s.textures.createCanvas(key,px*2,px*2),g=tex.getContext();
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
  /* 固定管：只要接得到就有一段真的管子，沒接上的是暗的 */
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

  /* ---------- 每一格上的東西 ---------- */
  const wheels={},handles={},lanePieces=[],windows={};
  let slot=null,waterwheel=null,hatch=null;
  const drawLanes=st=>{
    for(const p of lanePieces.splice(0))p.destroy();
    for(const t of tiles)if(t.lanes||t.openLanes)for(const pair of lanesOf(t,st))lanePieces.push(piece(scrAll(pair),...at(t)));
    if(hatch&&s.textures.exists("h-hatch-open"))fit(hatch.setTexture(gateOpen(st)?"h-hatch-open":"h-hatch"),"h-hatch");
  };
  const drawSlot=st=>{
    const t=data.tiles[data.missing.tile],[x,y]=at(t);
    slot?.destroy();
    slot=st.installed?img("h-lost-pipe",x,y,4.1).setAngle(90):img("h-slot-empty",x,y,4.1);
  };
  for(const t of tiles){
    const [x,y]=at(t);
    if(t.port){
      img("h-pipe-end",x,y,4.2);
      const green=data.trips.some(p=>p.action==="send"&&p.from===t.id),gold=data.trips.some(p=>p.action==="ring"&&p.from===t.id);
      s.add.graphics().setDepth(4.3).lineStyle(3,green?0x80e4af:gold?0xffd177:0xcbdbe1,.95).strokeCircle(x,y,20);
      continue;
    }
    if(t.missing){drawSlot(state);continue}
    if(t.waterwheel)waterwheel=img("h-waterwheel",x,y,3.4);
    if(t.gate){
      const up=cell(t.x,t.y-1),[ux,uy]=up?at(up):[x,y-52];
      hatch=img("h-hatch",(x+ux)/2,(y+uy)/2,4.25);
    }
    if(t.lanes||t.openLanes)continue;
    if(t.turns)img("h-wheel",x,y,3.5); /* 圓盤墊在固定管下面：接進來的管頭看得到，缺口才明顯 */
    const part=piece(scrAll(lanesOf(t,state)[0]),x,y);
    if(t.turns)wheels[t.id]={t,piece:part};
  }
  drawLanes(state);light(state);

  /* 暗管：牆後的管子看不到，只有小窗；球經過窗會亮，留下亮痕 */
  if(cfg.dark){
    const d=cfg.dark,w=d.x2-d.x1,h=d.y2-d.y1,cx=d.x1+w/2,cy=d.y1+h/2;
    const tex=s.textures.exists("h-dark-wall")&&s.textures.get("h-dark-wall").getSourceImage();
    (tex?s.add.tileSprite(cx,cy,w,h,"h-dark-wall").setTileScale(h/tex.height):s.add.rectangle(cx,cy,w,h,0x1b2036)).setDepth(4.8);
    s.add.graphics().setDepth(4.85).lineStyle(4,0x8a6a3a,.85).strokeRect(d.x1,d.y1,w,h).lineStyle(1.5,0x000000,.7).strokeRect(d.x1+4,d.y1+4,w-8,h-8);
    for(const t of tiles)if(t.window){
      const [x,y]=at(t);
      windows[t.window]={x,y,im:img("h-peep-window",x,y,5)};
      markBadge(t.window,x,y+46,5.1);
    }
  }
  const litWindow=(name,on)=>{const w=windows[name];if(!w)return;const key=on?"h-peep-window-lit":"h-peep-window";if(s.textures.exists(key))fit(w.im.setTexture(key),key)};

  /* 地面把手與指針：指針畫的就是轉輪現在的兩個管口 */
  for(const id of data.wheels){
    const t=data.tiles[id],x=t.px,floor=t.position==="floor"?B:data.positions[t.position].y+4,ports=scrAll(lanesOf(t,state)[0]);
    shade(x,60,floor);
    const post=stand("h-handle",x,6.4,floor);
    const pointer=img("h-pointer",x,floor-104,6.5).setAngle(90*pipeQuarter("ne",ports));
    handles[id]={post,pointer,x,scale:post.scaleY};
    if(t.mark)markBadge(t.mark,x,floor-19,6.55);
  }

  /* ---------- 寄件台、櫃台與鈴、回信匣、歸位鈴 ---------- */
  const desk=data.tiles[data.trips[0].from],deskX=desk.px;
  shade(deskX,110);stand("h-send-desk",deskX,6.2);room.plate(deskX,GROUND_Y+6,"寄件台");
  /* 櫃台：sink＝綠球到的管口，bell＝搖鈴的位置（也是金球出發的地方） */
  const counters={};
  for(const c of cfg.counters){
    const base=c.base??B,onTop=c.bell!==undefined&&Math.abs(c.bell-c.x)<80;
    shade(c.x,140,base);stand("h-counter",c.x,6.2,base);
    let bell=null,bellAt=null;
    if(c.bell!==undefined){
      let y=base-58;
      if(!onTop){y=base-46;shade(c.bell,50,base);stonePillarStub(s,c.bell,y,base-y).setDepth(6.25)}
      bell=stand("h-counter-bell",c.bell,6.3,y);bellAt=[c.bell,y-26];
    }
    room.plate(c.x,base+2,c.label||"櫃台");
    if(c.bellLabel)room.plate(c.bell,base+2,c.bellLabel);
    counters[c.sink]={...c,base,bell,bellAt,top:base-110};
  }
  /* 金球從哪個鈴出發、綠球到哪個櫃台 */
  const counterOfSource=id=>{const i=data.trips.findIndex(p=>p.from===id);return counters[data.trips[i-1]?.to]};
  const resets={};
  for(const [position,spot] of Object.entries(data.positions)){
    if(spot.reset===undefined||position==="nest")continue;
    const x=spot.reset,sh=shade(x,56),bell=stand("h-reset-bell",x,6.4),plate=room.plate(x,GROUND_Y+6,"歸位鈴");
    resets[position]={x,hide(){sh.setVisible(false);bell.setVisible(false);plate.setVisible(false)}};
  }
  /* 回信匣：畫在收件管口旁邊，管子接進匣子 */
  const boxSink=data.trips.filter(p=>p.action==="ring").map(p=>data.tiles[p.to])[0];
  let replyBox=null;
  if(boxSink){
    const [x,y]=at(boxSink),side=scr(boxSink.port);
    /* 管口很低時匣子往上收，不壓到地上的歸位鈴和主角 */
    const [bx,by]=side==="e"?[x-34,Math.min(y+6,300)]:side==="w"?[x+34,Math.min(y+6,300)]:side==="s"?[x,y-24]:[x,y+40];
    replyBox=img("h-reply-box",bx,by,5);
    room.plate(bx,by+66,"回信匣");
  }
  const openBox=()=>{if(replyBox&&s.textures.exists("h-reply-box-open"))fit(replyBox.setTexture("h-reply-box-open"),"h-reply-box-open")};
  if(PuzzlePipes.solved(state))openBox();

  /* 地面管閘（第 8 房）：鐵柵擋住乙櫃台那一側，甲的回信寄出後打開。
     舊存檔整區放行（opened）時門是開的：畫面、碰撞用同一個條件 */
  let grate=null;
  if(cfg.grate){
    const x=cfg.grate,h=178,open=()=>gateOpen(current)||room.opened("hall-8");
    grate=s.add.container(0,0).setDepth(6.6);
    grate.add(s.add.rectangle(x,GROUND_Y+4,62,h-22,0x05060f,.45).setOrigin(.5,1));
    for(const dx of [-17,0,17]){
      const has=s.textures.exists("h-fence"),im=s.add.image(x+dx,GROUND_Y+8,has?"h-fence":zoneStandIn(s,28,h)).setOrigin(.5,1);
      if(has)im.setScale(h/im.height);
      grate.add(im);
    }
    room.walls.push({x,half:28,solid:true,art:grate,shake:()=>Barrier.shake(s,grate),on:()=>!open()});
    if(open())grate.setVisible(false);
  }
  const openGrate=()=>{
    if(!grate?.visible)return;
    zoneSfx("gate-valve");s.tweens.add({targets:grate,y:-150,alpha:0,duration:700,ease:"Quad.InOut",onComplete:()=>grate.setVisible(false)});
  };

  /* ---------- 升降台（第 7 房）：平台跟著 state.lift 上下 ---------- */
  let lift=null;
  if(cfg.lift){
    const L=cfg.lift,cx=(L.x1+L.x2)/2,w=L.x2-L.x1,low=GROUND_Y+2,high=L.top;
    /* 解開以後升降台固定停在樓上、鐵梯垂著（碰撞也當樓上有地板），畫面跟腳下要一致 */
    const at=(to,st)=>PuzzlePipes.solved(st)?"upper":to;
    const chains=s.add.graphics().setDepth(5.6),deck=s.add.container(cx,at(state.lift,state)==="upper"?high:low).setDepth(5.9),g=s.add.graphics();
    g.fillStyle(0x2a2030,1).fillRect(-w/2,0,w,18).fillStyle(0xc09a4a,1).fillRect(-w/2,0,w,5).fillStyle(0x6a5228,1).fillRect(-w/2,14,w,4);
    for(let x=-w/2+10;x<w/2;x+=24)g.fillStyle(0xe8cc7a,1).fillCircle(x,10,2.5);
    deck.add(g);
    const draw=()=>{
      chains.clear().lineStyle(3,0x8d93ad,.9);
      for(const x of [L.x1+10,L.x2-10])chains.lineBetween(x,104,x,deck.y);
      chains.fillStyle(0x6a5228,1).fillRect(L.x1,98,w,8).fillStyle(0xc09a4a,1).fillRect(L.x1,98,w,3); /* 吊梁：吊鏈只到這裡，不伸進上面的字 */
      if(deck.y<low-30){ /* 升上去之後垂下一道鐵梯：按上爬上去 */
        chains.lineStyle(4,0xb89a58,1);for(const x of [cx-18,cx+18])chains.lineBetween(x,deck.y+16,x,GROUND_Y+4);
        for(let y=deck.y+34;y<GROUND_Y;y+=20)chains.lineBetween(cx-18,y,cx+18,y);
      }
    };
    draw();
    let goal=at(state.lift,state);
    lift={deck,move(to){
      to=at(to,current);if(to===goal)return;goal=to;zoneSfx("gate-valve");
      s.tweens.killTweensOf(deck);s.tweens.add({targets:deck,y:to==="upper"?high:low,duration:calm()?200:620,ease:"Quad.InOut",onUpdate:draw,onComplete:draw});
    }};
    room.plate(cx,GROUND_Y+6,"升降台");
  }

  const ringBell=(c,word)=>{
    if(!c?.bell)return;
    const [x,y]=c.bellAt;zoneSfx("desk-bell");s.fxRing(x,y,0xffe694,1);
    if(word)s.floatText(c.x,c.base-150,word,"#ffe694",24,false,"rgba(10,12,28,.88)");
    s.tweens.add({targets:c.bell,angle:{from:-14,to:14},duration:80,yoyo:true,repeat:3,onComplete:()=>c.bell.setAngle(0)});
  };

  /* ---------- 球走的路 ---------- */
  /* 邏輯給的格子路徑 → 畫面上的折線；marks＝每進一格的累積長度 */
  function polyline(run,st){
    const pts=[],marks=[];let len=0,prev=null,prevExit=null;
    const add=p=>{const q=pts[pts.length-1];if(q){const step=Math.hypot(p[0]-q[0],p[1]-q[1]);if(step<.5)return;len+=step}pts.push(p)};
    for(const f of run.path){
      const t=cell(f.x,f.y),c=at(t),r=radius(t),edge=side=>[c[0]+PIPE_DIR[scr(side)][0]*r,c[1]+PIPE_DIR[scr(side)][1]*r];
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
      const {x,y,side}=run.stop.port,t=cell(x,y),c=at(t),r=radius(t),[dx,dy]=PIPE_DIR[scr(side)],n=cell(x+PIPE_DIR[side][0],y+PIPE_DIR[side][1]);
      /* 接得到隔壁的固定管就滾到管子盡頭才掉：缺口看得見的地方在隔壁那一端 */
      if(n&&links.some(L=>(L.a===t&&L.b===n)||(L.a===n&&L.b===t)))for(const p of route(t,side,n))add(p);
      else add([c[0]+dx*(r+18),c[1]+dy*(r+18)]);
      drop={port:pts[pts.length-1]};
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
  let flying=null,left=null,ringAt=0,line=null;
  const clearLeft=()=>{if(!left)return;for(const o of left){s.tweens.killTweensOf(o);o.destroy()}left=null};
  const orb=(gold,x,y)=>{
    const ball=img(gold?"h-ball-gold":"h-ball-green",x,y,8.7);
    const glow=s.add.image(x,y,"dress-glow").setBlendMode(Phaser.BlendModes.ADD).setTint(gold?0xffc14a:0x54e08a).setScale(1.7).setDepth(8.6);
    return {ball,glow,place:(px,py)=>{ball.setPosition(px,py);glow.setPosition(px,py)},show:on=>{ball.setVisible(on);glow.setVisible(on)},destroy:()=>{ball.destroy();glow.destroy()}};
  };
  /* 牆後看不到球，只有經過小窗那一下看得到 */
  const hiddenAt=(x,y)=>{
    const d=cfg.dark;if(!d||x<d.x1||x>d.x2||y<d.y1||y>d.y2)return false;
    return !Object.values(windows).some(w=>Math.hypot(w.x-x,w.y-y)<34);
  };
  const HOP=260,FALL=340;let rumble=null;
  function stopRoll(){rumble?.remove();rumble=null;zoneSfxStop("ball-roll")}
  function play(run,st){
    clearLeft();
    for(const name in windows)litWindow(name,false);
    line=polyline(run,st);current=st;
    const gold=run.ball==="gold",c=gold&&counterOfSource(run.from);
    const from=gold?[c.bellAt[0],c.bellAt[1]-30]:[deskX,B-112],o=orb(gold,...from);
    const travel=Math.min(2300,run.durationMs),effects=run.effects||[];
    flying=o;
    zoneSfx("ball-send");s.fxSpark(from[0],from[1],1,gold?0xffd177:0x80e4af);
    let passed=0,effect=0;
    const roll=()=>{if(room._disposed)return;zoneSfxHold("ball-roll");rumble=s.time.addEvent({delay:720,loop:true,callback:()=>zoneSfxHold("ball-roll")}); /* 音檔 0.8 秒：球還在滾就接下一段；走掉房間計時器跟著沒了 */s.tweens.addCounter({from:0,to:line.len,duration:travel,onUpdate:tw=>{
      const v=tw.getValue(),[x,y]=pointAt(line.pts,v);o.place(x,y);o.show(!hiddenAt(x,y));
      for(const [name,w] of Object.entries(windows))if(Math.hypot(w.x-x,w.y-y)<22&&!w.seen){w.seen=true;litWindow(name,true);playCue("ui-click",1.8)}
      while(passed<line.marks.length&&v>=line.marks[passed]){if(passed&&!cfg.dark)playCue("ui-click",1.5+passed*.05);passed++}
      while(effect<effects.length&&passed>effects[effect].at){
        const {lift:to}=effects[effect++];lift?.move(to);
        if(waterwheel)s.tweens.add({targets:waterwheel,angle:waterwheel.angle+(to==="upper"?360:-360),duration:900,ease:"Sine.InOut"});
      }
    },onComplete:()=>{
      stopRoll();
      for(const w of Object.values(windows))w.seen=false;
      if(run.stop.status!=="drop")return;
      if(!line.drop){o.show(false);zoneSfx("ball-drop");return} /* 掉在牆後：看不到，只聽得到 */
      const [x]=line.drop.port;
      s.tweens.add({targets:[o.ball,o.glow],y:GROUND_Y-12,duration:FALL,ease:"Quad.In",onComplete:()=>{zoneSfx("ball-drop");s.fxDust(x,GROUND_Y+2,.9,.6)}});
    }})};
    s.tweens.addCounter({from:0,to:1,duration:HOP,onUpdate:tw=>{
      const k=tw.getValue(),to=line.pts[0];o.place(Phaser.Math.Linear(from[0],to[0],k),Phaser.Math.Linear(from[1],to[1],k)-60*4*k*(1-k));
    },onComplete:roll});
    return HOP+travel+(run.stop.status==="drop"?FALL:0);
  }
  /* 球到站／掉出來之後 */
  function done(run,st){
    const o=flying;flying=null;current=st;stopRoll();
    s.cameras.main.startFollow(s.hero,false,.08,.08);
    if(run.lift)lift?.move(run.lift);
    drawLanes(st);light(st);if(gateOpen(st))openGrate();
    if(!o)return;
    const status=run.stop.status;
    if(status==="arrived"){
      o.destroy();
      if(run.ball==="green"){
        const c=counters[run.stop.at],[x,y]=at(data.tiles[run.stop.at]);s.fxSpark(x,y,1.3,0x80e4af);
        if(c?.bell)ringBell(c,"叮！信到了");else s.floatText(c?.x??x,y-30,"信送到了","#ffe694",24,false,"rgba(10,12,28,.88)");
        hallNote(0);hallNote(1);hallNote(2);
      }else{
        const [x,y]=at(data.tiles[run.stop.at]);openBox();s.fxSpark(x,y,1.3,0xffd177);zoneSfx("reply-in");hallNote(3);
        s.floatText(x,y-20,"✉ 回信到了","#ffe694",24,false,"rgba(10,12,28,.88)");
      }
      return;
    }
    playCue("quiz-wrong");
    if(status==="drop"&&line.drop){
      const [px,py]=line.drop.port;
      s.fxSmoke(px,py,1.2);
      /* 球留在地上發亮，掉出來的那個管口打上紅圈，一看就知道是哪一節 */
      const ring=s.add.graphics().setDepth(4.6);ring.lineStyle(4,0xff7a5c,1).strokeCircle(px,py,19);
      const arrow=s.add.text(px,py+34,"▼",{fontFamily:FLOAT_FONT,fontSize:"22px",color:"#ff9a7a",stroke:"#2e050b",strokeThickness:5}).setOrigin(.5).setDepth(8.8);
      if(!calm())s.tweens.add({targets:[ring,arrow],alpha:.35,duration:420,yoyo:true,repeat:-1});
      left=[o.ball,o.glow,ring,arrow];
      room.say0("球從打紅圈的管口掉出來了。看看那一節接到哪裡。");
    }else if(status==="drop"){
      o.destroy();
      const last=run.stop.lastWindow;
      for(const name of run.windows)litWindow(name,true);
      room.say0(last?"球亮過"+HALL_MARKS[last][1]+"窗之後就沒聲音了。找刻著"+HALL_MARKS[last][1]+"的把手。":"球進了牆就沒聲音了，一扇窗都沒亮。看看牆外那一節。");
    }else{
      left=[o.ball,o.glow];
      room.say0(status==="loop"?"球在管子裡繞圈圈，出不來。":"信跑到別的地方去了，這不是它要去的管口。");
    }
  }

  /* 人在哪一層（第 7 房）：提示要指的機關在另一層，先指升降台 */
  const tileOfAction=a=>a.startsWith("turn:")?data.tiles[a.slice(5)]:null;
  return {
    resets,lift,
    /* 升降台已經把球送上去了，再寄一次沒有新結果 */
    missing:(a,st)=>a==="send"&&st.lift==="upper"?true:null,
    thingFor(a,st){
      if(cfg.lift){
        if(a==="walk:upper"||a==="walk:floor"||a==="call")return "lift";
        const need=tileOfAction(a)?.position||(a==="ring"?"upper":a==="send"||a==="reset"?"floor":null);
        if(need&&(need==="upper")!==!!room.up)return "lift";
      }
      if(a==="ring")return st.position==="annex"?"ring-b":"ring";
      if(a==="reset")return st.position==="annex"?"reset-b":"reset";
      return a;
    },
    /* 不是機關的下一步（走過去就好）指哪裡 */
    point(a){
      if(a==="walk:nest")return [data.width-70,GROUND_Y-60];
      if(a==="walk:annex"||a==="walk:floor")return [cfg.grate,GROUND_Y-90];
      return null;
    },
    control(id,thing){
      const x=thing.x,base=thing.base??GROUND_Y,why=text=>st=>PuzzlePipes.solved(st)?"這一段已經接好了。":typeof text==="function"?text(st):text;
      if(id.startsWith("turn:"))return {glowAt:[x,base-56],why:why("現在轉不動。")};
      if(id==="send")return {glowAt:[x,B-70],why:why("綠球已經到櫃台了，接下來換回信。")};
      if(id==="ring")return {glowAt:[x,base-86],why:why(st=>st.step===0?"櫃台還沒收到信，搖鈴也沒有東西可以回。":st.step>1?"甲的回信已經寄出了，現在換乙櫃台。":"現在搖不動。")};
      if(id==="ring-b")return {glowAt:[x,B-70],why:why("乙櫃台還沒收到信，搖鈴也沒有東西可以回。")};
      if(id==="install")return {glowAt:[x,B-70],why:why(st=>st.installed?"管節已經裝好了。":st.hasPipe?"人要站在缺槽下面才裝得上。":"缺一節刻著羽紋的管子。偷信鬼叼回夾層郵道的窩裡了，往右走回去找。")};
      return {glowAt:[x,B-64],why:()=>"沒有掉出來的球，不用歸位。"};
    },
    change(a,before,after){
      current=after;
      if(a.startsWith("turn:")){
        const id=a.slice(5),w=wheels[id],h=handles[id],t=data.tiles[id];
        const was=scrAll(lanesOf(t,before)[0]),now=scrAll(lanesOf(t,after)[0]);
        const turn=base=>{const d=(pipeQuarter(base,now)-pipeQuarter(base,was)+4)%4;return d===3?-90:d*90};
        zoneSfx("pipe-turn");
        for(const [o,base] of [[w.piece,"ws"],[h.pointer,"ne"]]){
          s.tweens.killTweensOf(o);o.setAngle(90*pipeQuarter(base,was));
          s.tweens.add({targets:o,angle:o.angle+turn(base),duration:220,ease:"Back.Out"});
        }
        s.tweens.add({targets:h.post,scaleY:{from:h.scale*.9,to:h.scale},duration:180});
        light(after);
      }else if(a==="reset"){
        clearLeft();for(const name in windows)litWindow(name,false);
        const spot=resets[after.position]||resets.floor;zoneSfx("room-reset");s.fxRing(spot.x,B-70,0xffe27a,1.1);
        if(after.lift)lift?.move(after.lift);
      }else if(a==="install"){
        const [x,y]=at(data.tiles[data.missing.tile]);drawSlot(after);light(after);
        zoneSfx("pipe-turn");s.fxRing(x,y,0xffe27a,1.2);s.fxSpark(x,y,1.4,0xffd98a);room.say0("喀！刻著羽紋的管節裝回去了。");
      }else if(a==="call")lift?.move(after.lift);
    },
    play,done,
    solved(){openBox();lift?.move("upper");if(grate)openGrate()},
    dispose(){stopRoll()},
    /* 提示第三段：把下一步做給你看（半透明，不會真的動到機關） */
    demo(a,st){
      if(a.startsWith("turn:")){
        const id=a.slice(5),t=data.tiles[id],next=PuzzlePipes.apply(st,a),[x,y]=at(t),ports=scrAll(lanesOf(t,next)[0]);
        const ghost=piece(ports,x,y,t.hidden?5.3:4.5).setTint(0xffe694).setAlpha(0);
        s.tweens.add({targets:ghost,alpha:.9,duration:420,yoyo:true,repeat:2,hold:200,onComplete:()=>ghost.destroy()});
      }else if(a==="send"||a==="ring"){
        const run=PuzzlePipes.apply(st,a).lastRun;if(!run||cfg.dark)return; /* 暗管房不能把牆後的路演出來 */
        const path=polyline(run,st),o=orb(run.ball==="gold",...path.pts[0]);o.ball.setAlpha(.5);o.glow.setAlpha(.4);
        s.tweens.addCounter({from:0,to:path.len,duration:1500,onUpdate:tw=>o.place(...pointAt(path.pts,tw.getValue())),onComplete:o.destroy});
      }
    },
    update(time,dt,host){
      current=host.state;
      /* 房間比畫面寬：球在跑的時候鏡頭跟著球 */
      if(flying&&s.worldW+s.padR>1170){
        const cam=s.cameras.main,max=Math.max(0,s.worldW+s.padR-1170);
        cam.stopFollow();cam.scrollX+=(Phaser.Math.Clamp(flying.ball.x-585,0,max)-cam.scrollX)*Math.min(1,dt/120);
      }
      const st=host.state;
      /* 走過管閘就是換區（乙櫃台那一側） */
      if(cfg.grate&&!host.running){
        const side=s.hero.x<cfg.grate?"annex":"floor";
        if(side!==st.position)host.act("walk:"+side);
      }
      /* 等搖鈴的櫃台偶爾自己響一下 */
      if(st.step%2===1&&!host.running&&!QuestUi.open&&!PuzzlePipes.solved(st)&&time>ringAt){
        ringAt=time+2800;ringBell(counterOfSource(data.trips[st.step].from),"叮叮！");
      }
    }
  };
}
