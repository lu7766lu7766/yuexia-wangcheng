"use strict";
/* v88 回信室（pro-05）：成對的符文、月紋石／星紋石升降機關、橫樑燈與失控長廊追逐。
   盤面規則全在 puzzle-gates.js，座標＝遊戲畫面座標（GROUND_Y=470）。
   第一階段先實作：第 2 房（一開一關）、第 8 房（失控長廊）、第 9 房（守衛房・墨影）。 */
const REPLY_ART="assets/hd88/";
const REPLY_TEX={
  "r-bg-front":REPLY_ART+"bg-reply-front.webp",
  "r-bg-gate":REPLY_ART+"bg-reply-gate.webp",
  "r-bg-long":REPLY_ART+"bg-reply-long.webp",
  "r-door":"assets/hd82/door-stone.webp",
  "r-npc":"assets/hd73/reply-npc.webp",
  "r-foe":"assets/hd73/reply-foe.webp",
  "r-slab":"assets/hd73/reply-slab.webp",
  "r-crate":"assets/hd82/crate.webp",
  "r-candle":"assets/hd94/props/candelabra.webp",
  "r-crack-wall":"assets/hd84/crack-wall.webp",
  "r-crack-wall-broken":"assets/hd84/crack-wall-broken.webp",
  "z-chest-shut":"assets/hd83/chest-shut.webp",
  "z-chest-open":"assets/hd83/chest-open.webp",
  ...Object.fromEntries([
    "beam","beam-lamp-off","beam-lamp-on","bridge","chasm-deep","chasm-left","chasm-right",
    "crack","frame-full","frame-moon","frame-new","frame-star","gate-glow","mover",
    "open-lever","pedal-down","pedal-up","portcullis","safe-lamp","shut-lever",
    "slab-burst","stone-full","stone-moon-mid","stone-moon-top","stone-new","stone-star"
  ].map(n=>["r-"+n,REPLY_ART+n+".webp"]))
};
const REPLY_SIZE={
  frame:[120,200],lever:[70,90],stone:[90,60],bridge:[100,30],portcullis:[60,230],mover:[130,30],
  beam:[200,40],lamp:[30,40],pedal:[90,20],safeLamp:[40,110],crack:[60,150],slabBurst:[160,200],gateGlow:[100,170]
};
const REPLY_NOTES=[
  "符文信：送來的是文字加符文",
  "羽毛筆：照著符文畫出來",
  "破石板：少了收尾就停不下來",
  "拓本：收尾的符文多一條斜線"
];
const REPLY_CEIL_Y=98; /* 碰頂停止上限：留出頂部提示框與 HUD 空間 */
const REPLY_DOOR_HEX={moon:0x93c5fd,star:0xfde047,crescent:0xa5b4fc,full:0xfcd34d,d1:0xa5b4fc,d2:0xfde047,d3:0xfcd34d};

function replyNote(i){const t="回信室・"+REPLY_NOTES[i];if(!S.clues.includes(t)){S.clues.push(t);save();renderClues()}}

/* ===== 邏輯轉接層：對齊 zone-puzzle.js 契約，不改 puzzle-gates.js 規則 ===== */
const ReplyGatesAdapter={
  start:(id)=>PuzzleGates.start(id),
  actions:(state)=>PuzzleGates.actions(state),
  apply:(state,action)=>PuzzleGates.apply(state,action),
  run:(state)=>PuzzleGates.run(state),
  solved:(state)=>PuzzleGates.solved(state),
  save:(state)=>PuzzleGates.save(state),
  load:(id,record)=>PuzzleGates.load(id,record)
};

/* ===== 第 8 房追逐開關（預設關閉，隨時可開可關，不擋盤面與手機按鍵） ===== */
const ReplyChaseUI=(()=>{
  let btn=null,onToggle=null;
  function ensureDom(){
    if(btn)return;
    const style=document.createElement("style");
    style.id="replyChaseStyle";
    style.textContent=`
      #replyChaseBtn{position:fixed;left:calc(12px + env(safe-area-inset-left));top:112px;z-index:9;display:inline-flex;align-items:center;gap:6px;
        padding:6px 12px;border-radius:999px;border:1.5px solid #c4a0f8;background:rgba(16,14,34,.92);
        color:#efe3ff;font:700 13px/1 system-ui,"Noto Sans TC",sans-serif;cursor:pointer;box-shadow:0 4px 12px rgba(0,0,0,.45)}
      #replyChaseBtn[hidden]{display:none}
      #scr-game.hidden #replyChaseBtn,#scr-game.quest-talk #replyChaseBtn,#scr-game.layout-edit #replyChaseBtn,body.layout-editing #replyChaseBtn,
      body:has(#introLayer:not(.hidden),#helpPanel:not(.hidden),#settingsPanel:not(.hidden),#pausePanel:not(.hidden),#teacherPanel:not(.hidden),#slotPanel:not(.hidden),#roomPanel:not(.hidden),#jobPanel:not(.hidden),#bossMissingPanel:not(.hidden),#proofPanel:not(.hidden),#echoPanel:not(.hidden)) #replyChaseBtn{display:none!important}
      #replyChaseBtn.is-on{border-color:#ff8ea8;background:rgba(52,18,44,.94);color:#ffd6e0}
      #replyChaseBtn .rc-dot{width:9px;height:9px;border-radius:50%;background:#6b7280}
      #replyChaseBtn.is-on .rc-dot{background:#ff6b8b;box-shadow:0 0 8px #ff6b8b}
      @media(max-height:420px){#replyChaseBtn{top:96px;left:calc(10px + env(safe-area-inset-left));padding:5px 10px;font-size:12px}}
    `;
    document.head.appendChild(style);
    btn=document.createElement("button");
    btn.id="replyChaseBtn";btn.type="button";btn.hidden=true;
    btn.onclick=()=>onToggle?.();
    (document.getElementById("scr-game")||document.body).appendChild(btn);
  }
  function show(enabled,catches,cb){
    ensureDom();onToggle=cb;btn.hidden=false;update(enabled,catches);
  }
  function update(enabled,catches){
    if(!btn)return;
    btn.classList.toggle("is-on",!!enabled);
    btn.setAttribute("aria-pressed",enabled?"true":"false");
    btn.innerHTML=`<span class="rc-dot"></span><span>${enabled?`追逐：開（${catches}/3）`:"追逐：關"}</span>`;
  }
  function hide(){if(btn)btn.hidden=true;onToggle=null}
  return {show,update,hide};
})();

/* ===== 斷崖（共用手繪 chasm-left／right／deep；depth 6.12–6.15 蓋掉 stonePit 白亮條且接齊地磚） ===== */
function replyChasm(s,from,to){
  const gap=to-from,H=86;
  if(s.textures.exists("r-chasm-deep")&&s.textures.exists("r-chasm-left")&&s.textures.exists("r-chasm-right")){
    s.add.image(from-16,GROUND_Y-6,"r-chasm-deep").setOrigin(0,0).setDisplaySize(gap+32,H).setDepth(6.12);
    s.add.image(from-84,GROUND_Y-8,"r-chasm-left").setOrigin(0,0).setDisplaySize(116,H).setDepth(6.15);
    s.add.image(to+84,GROUND_Y-8,"r-chasm-right").setOrigin(1,0).setDisplaySize(116,H).setDepth(6.15);
    return;
  }
  const key="r-cv-chasm-"+gap;
  if(!s.textures.exists(key)){
    const tex=s.textures.createCanvas(key,gap,H),ctx=tex.getContext();
    const bg=ctx.createLinearGradient(0,0,0,H);
    bg.addColorStop(0,"#1a2038");bg.addColorStop(.4,"#0e1326");bg.addColorStop(1,"#050712");
    ctx.fillStyle=bg;ctx.fillRect(0,0,gap,H);
    tex.refresh();
  }
  s.add.image(from,GROUND_Y,key).setOrigin(0,0).setDepth(6.02);
  const cap=(x,w)=>{
    const g=s.add.graphics({x,y:GROUND_Y-8}).setDepth(6.05);
    g.fillStyle(0x2a334e,1).fillRect(0,0,w,18);
  };
  cap(from-80,84);cap(to-4,84);
}

/* ===== 缺圖占位：星門框（哥德金拱框＋星徽） ===== */
function drawStarFrame(s,x,baseY,w,h,depth){
  if(s.textures.exists("r-frame-star")){
    return s.add.image(x,baseY,"r-frame-star").setOrigin(.5,1).setDisplaySize(w,h).setDepth(depth);
  }
  const g=s.add.graphics({x,y:baseY}).setDepth(depth);
  const hw=w*.38,top=-h+18;
  g.lineStyle(8,0x333c58,1).strokeRect(-hw,top+46,hw*2,h-64);
  g.lineStyle(3,0xe6c86e,.95).strokeRect(-hw+3,top+49,hw*2-6,h-70);
  /* 拱頂 */
  g.lineStyle(8,0x333c58,1);g.beginPath();g.arc(0,top+46,hw,Math.PI,0,false);g.strokePath();
  g.lineStyle(3,0xfde047,.95);g.beginPath();g.arc(0,top+46,hw-3,Math.PI,0,false);g.strokePath();
  /* 星徽 */
  const sy=top+8;
  g.fillStyle(0x1a1f36,1).fillCircle(0,sy,15);
  g.lineStyle(2,0xfde047,1).strokeCircle(0,sy,15);
  const pts=[];
  for(let i=0;i<8;i++){const a=-Math.PI/2+i*Math.PI/4,r=i%2?5:12;pts.push({x:Math.cos(a)*r,y:sy+Math.sin(a)*r})}
  g.fillStyle(0xfde047,1).fillPoints(pts,true);
  return g;
}

/* ===== 回信室盤面與物理畫面 ===== */
function replyGateView(room,initState,cfg){
  const s=room.s,board=cfg.board,def=PuzzleGates.ROOMS[board],calm=()=>s.fxReduced;
  const B=GROUND_Y+4;
  const img=(key,x,y,w,h,depth)=>{
    const ok=s.textures.exists(key);
    const im=s.add.image(x,y,ok?key:zoneStandIn(s,w||32,h||32)).setDepth(depth);
    if(w&&h)im.setDisplaySize(w,h);
    return im;
  };
  let curState=initState;

  /* ---- 平台與實心石牆（含真實站立面與側面擋牆） ---- */
  const wallBodies=[];
  /* 瞬移、爆衝要知道哪裡有牆：石牆，加上這一刻擋著路的石頭（條件跟下面 update 擋人的一樣） */
  (room.solids||=[]).push(()=>[...wallBodies.map(w=>({...w,top:w.top+16})),
    ...(room.opened("reply-"+board)||PuzzleGates.solved(curState)?[]:Object.values(stoneObjs).filter(o=>o.blocks&&o.curBottom-o.curTop>46)
      .map(o=>({x1:o.x-o.w/2,x2:o.x+o.w/2,top:o.curTop+18,bottom:o.curBottom-6})))]);
  for(const p of def.platforms){
    if(p.kind==="wall"){
      const h=GROUND_Y-p.y,w=p.x2-p.x1,cx=(p.x1+p.x2)/2;
      /* 石牆本體：沿用 stone-moon-mid 砌石貼圖（偏暗區隔可升月石）＋立體可踩石板頂蓋 */
      if(s.textures.exists("r-stone-moon-mid")){
        s.add.tileSprite(cx,p.y+18,w,h-18,"r-stone-moon-mid").setOrigin(.5,0).setTileScale(w/220).setTint(0x606c8e).setDepth(3.6);
      }else{
        s.add.rectangle(cx,p.y+h/2,w,h,0x283049).setDepth(3.6);
      }
      if(!s.roomLedge({ledge:"stone"},{x1:p.x1-4,x2:p.x2+4,top:p.y}))stoneSlab(s,p.x1-4,p.y,w+8,20);
      const wg=s.add.graphics().setDepth(3.65);
      wg.lineStyle(2,0x22293f,.9).lineBetween(p.x1,p.y+20,p.x1,GROUND_Y+4).lineBetween(p.x2,p.y+20,p.x2,GROUND_Y+4);
      const z=s.add.zone(cx,p.y+10,w+4,20);s.physics.add.existing(z,true);
      (s.platformColliders||(s.platformColliders=[])).push(
        s.physics.add.collider(s.hero,z,null,()=>s.hero.body.velocity.y>=-20&&s.hero.body.bottom<=p.y+16)
      );
      wallBodies.push({x1:p.x1,x2:p.x2,top:p.y,bottom:GROUND_Y});
    }else if(p.kind==="ledge"){
      if(!s.roomLedge({ledge:"stone"},{x1:p.x1,x2:p.x2,top:p.y}))stoneSlab(s,p.x1,p.y,p.x2-p.x1,20);
      const z=s.add.zone((p.x1+p.x2)/2,p.y+10,p.x2-p.x1,20);s.physics.add.existing(z,true);
      (s.platformColliders||(s.platformColliders=[])).push(
        s.physics.add.collider(s.hero,z,null,()=>s.hero.body.velocity.y>=-20&&s.hero.body.bottom<=p.y+16)
      );
    }
  }
  /* 房 8 地面真實缺口（層次斷崖＋落谷安全拉回） */
  for(const g of (room.data?.gaps||[]))replyChasm(s,g.from,g.to);

  /* ---- 橫樑燈列（使用手繪 beam.webp＋beam-lamp-off／on.webp，亮燈改用清楚大圖徽，不用難讀小字） ---- */
  function drawBeamEmblem(g,kind,hex){
    g.clear();
    if(kind==="crescent"){
      /* 飽滿新月（左彎鉤） */
      const pts=[];
      for(let a=55;a<=305;a+=18)pts.push({x:Math.cos(a*Math.PI/180)*9.5+1.5,y:Math.sin(a*Math.PI/180)*9.5});
      for(let a=295;a>=65;a-=18)pts.push({x:Math.cos(a*Math.PI/180)*7.5+5.5,y:Math.sin(a*Math.PI/180)*8.0});
      g.fillStyle(0x101326,.85).fillCircle(0,0,12);
      g.fillStyle(hex,1).fillPoints(pts,true);
    }else if(kind==="full"){
      /* 明亮滿月圓盤 */
      g.fillStyle(0x101326,.85).fillCircle(0,0,12);
      g.fillStyle(hex,1).fillCircle(0,0,8.5);
      g.lineStyle(2,0xfff7cf,.95).strokeCircle(0,0,9);
    }else if(kind==="moon"){
      /* 上弦月 */
      const pts=[];
      for(let a=70;a<=290;a+=20)pts.push({x:Math.cos(a*Math.PI/180)*9+1,y:Math.sin(a*Math.PI/180)*9});
      for(let a=275;a>=85;a-=20)pts.push({x:Math.cos(a*Math.PI/180)*6.8+4.2,y:Math.sin(a*Math.PI/180)*7.5});
      g.fillStyle(0x101326,.85).fillCircle(0,0,12);
      g.fillStyle(hex,1).fillPoints(pts,true);
    }else if(kind==="star"){
      /* 銳利八芒星 */
      g.fillStyle(0x101326,.85).fillCircle(0,0,12);
      const pts=[];
      for(let i=0;i<8;i++){const a=-Math.PI/2+i*Math.PI/4,r=i%2?4.2:10;pts.push({x:Math.cos(a)*r,y:Math.sin(a)*r})}
      g.fillStyle(hex,1).fillPoints(pts,true);
    }
  }
  const beamGroups=[];
  function makeBeam(cx,y){
    const n=def.requiredDoors.length,slotW=56,bw=Math.max(146,n*slotW+52),bh=44;
    if(s.textures.exists("r-beam")){
      s.add.image(cx,y,"r-beam").setDisplaySize(bw,bh).setDepth(8.2).setScrollFactor(0);
    }else{
      const bg=s.add.graphics({x:cx,y}).setDepth(8.2).setScrollFactor(0);
      bg.fillStyle(0x14192e,.92).fillRoundedRect(-bw/2,-bh/2,bw,bh,9);
      bg.lineStyle(2,0xc8a454,.92).strokeRoundedRect(-bw/2,-bh/2,bw,bh,9);
    }
    const lamps=[];
    for(let i=0;i<n;i++){
      const lx=cx-(n-1)*slotW/2+i*slotW;
      const im=s.textures.exists("r-beam-lamp-off")
        ?s.add.image(lx,y,"r-beam-lamp-off").setDisplaySize(38,48).setDepth(8.3).setScrollFactor(0)
        :null;
      const ring=im?null:s.add.graphics({x:lx,y}).setDepth(8.3).setScrollFactor(0);
      const ico=s.add.graphics({x:lx,y}).setDepth(8.45).setScrollFactor(0);
      const txt=s.add.text(lx,y+1,String(i+1),{fontFamily:FLOAT_FONT,fontSize:"13px",fontStyle:"bold",color:"#d4dceb",stroke:"#0a0d1c",strokeThickness:3}).setOrigin(.5).setDepth(8.4).setScrollFactor(0);
      lamps.push({im,ring,ico,txt});
    }
    beamGroups.push({lamps});
  }
  makeBeam(585,96);
  function syncBeams(st){
    for(const grp of beamGroups){
      for(let i=0;i<grp.lamps.length;i++){
        const l=grp.lamps[i],doorId=st.openStack[i],meta=doorId?def.doors[doorId]:null;
        const hex=meta?(REPLY_DOOR_HEX[doorId]||0xffd98a):0xffffff;
        if(l.im){
          l.im.setTexture(meta&&s.textures.exists("r-beam-lamp-on")?"r-beam-lamp-on":"r-beam-lamp-off").setTint(hex);
        }else if(l.ring){
          l.ring.clear();
          l.ring.fillStyle(meta?hex:0x28324d,meta?.95:1).fillCircle(0,0,15);
        }
        if(meta){
          l.txt.setVisible(false);
          drawBeamEmblem(l.ico,meta.kind,hex);
        }else{
          l.ico.clear();
          l.txt.setVisible(true).setText(String(i+1)).setColor("#b6c4dc");
        }
      }
    }
  }

  /* ---- 門框與開關把手視覺 ---- */
  const frameObjs={},leverObjs={};
  const doorHandles=def.handles.filter(h=>h.kind==="open"||h.kind==="close");
  for(const h of doorHandles){
    const door=def.doors[h.target],hex=REPLY_DOOR_HEX[h.target]||0x93c5fd;
    const isClose=h.kind==="close",baseY=h.floor===0?GROUND_Y+4:def.zones[h.zone].y+4;
    const fh=h.floor>0?132:184,fw=h.floor>0?96:116;
    const frameKey=door.kind==="star"?"r-frame-star":door.kind==="new"||door.kind==="crescent"?"r-frame-new":door.kind==="full"?"r-frame-full":"r-frame-moon";
    const glow=s.textures.exists("r-gate-glow")
      ?s.add.image(h.x,baseY-fh*.02,"r-gate-glow").setOrigin(.5,1).setDisplaySize(fw*.76,fh*.88).setTint(hex).setAlpha(.85).setDepth(2.9).setVisible(false)
      :s.add.ellipse(h.x,baseY-fh/2,fw*.8,fh*.88,hex,.24).setBlendMode(Phaser.BlendModes.ADD).setDepth(2.9).setVisible(false);
    const frame=frameKey==="r-frame-star"
      ?drawStarFrame(s,h.x,baseY,fw,fh,3.1)
      :img(frameKey,h.x,baseY,fw,fh,3.1).setOrigin(.5,1);
    /* 門上方只留一塊乾淨門牌：「開 月門」／「關 月門」；若上方 200px 內有二樓平台（如房 7 關月門）略偏右下方；若左側緊鄰房間門（如房 7 開星門）略右移避開門牌 */
    const underLedge=h.floor===0&&def.platforms.some(p=>p.kind==="ledge"&&h.x>=p.x1-30&&h.x<=p.x2+30);
    const nearLeftDoor=h.floor===0&&!underLedge&&(room.data?.things||[]).some(t=>t.type==="door"&&h.x>t.x&&h.x-t.x<75);
    const badgeX=underLedge?h.x+32:nearLeftDoor?h.x+30:h.x;
    const badgeY=underLedge?baseY-152:nearLeftDoor?baseY-fh+6:baseY-fh-6;
    const badge=s.add.text(badgeX,badgeY,`${isClose?"關":"開"} ${door.label}`,{
      fontFamily:FLOAT_FONT,fontSize:"13px",fontStyle:"bold",color:isClose?"#ffb4bc":"#e8f0ff",
      stroke:"#080b18",strokeThickness:4,backgroundColor:"rgba(10,13,28,.86)",padding:{x:7,y:2}
    }).setOrigin(.5,1).setDepth(4.5);
    const ring=s.add.graphics({x:h.x,y:baseY-46}).setDepth(6.9).setVisible(false);
    ring.lineStyle(4,0xffe066,.95).strokeCircle(0,0,46);
    room.plates.push({t:badge,x:h.x,y0:badgeY}); /* 跟其他名牌一樣：頭上出現符號時往上讓開、不壓小地圖 */
    frameObjs[h.action]={glow,frame,badge,ring,doorId:h.target,isClose,baseX:h.x,baseY};
  }
  function syncFrames(st){
    for(const o of Object.values(frameObjs)){
      const open=st.openStack.includes(o.doorId);
      o.glow.setVisible(open);
      if(o.frame?.setAlpha)o.frame.setAlpha(open?1:.62);
      const hi=st.highlightDoor===o.doorId&&o.isClose;
      o.ring.setVisible(hi);
      if(hi&&!calm()&&!o.ring._pulsing){
        o.ring._pulsing=true;
        s.tweens.add({targets:o.ring,alpha:{from:1,to:.25},duration:380,yoyo:true,repeat:-1});
      }else if(!hi&&o.ring._pulsing){
        o.ring._pulsing=false;s.tweens.killTweensOf(o.ring);o.ring.setAlpha(1);
      }
    }
  }

  /* ---- 月紋石／星紋石（1 秒內升降、碰頂暫停、抬起主角、側邊退路） ---- */
  const stoneObjs={};
  const initStones=PuzzleGates.stoneStates(initState);
  for(const [sid,st] of Object.entries(initStones)){
    const door=def.doors[st.door],hex=REPLY_DOOR_HEX[st.door]||0x93c5fd;
    const isStar=door.kind==="star";
    const capKey=isStar?"r-stone-star":door.kind==="new"||door.kind==="crescent"?"r-stone-new":door.kind==="full"?"r-stone-full":"r-stone-moon-top";
    /* 暗色細虛線預告框（無填色，避免像色塊，清楚示意石頭將長到的高度） */
    const maxTop=Math.min(st.topY,door.stones.find(x=>x.id===sid).openY,door.stones.find(x=>x.id===sid).closedY);
    const maxBot=Math.max(st.bottomY,door.stones.find(x=>x.id===sid).openBottom,door.stones.find(x=>x.id===sid).closedBottom);
    const groove=s.add.graphics().setDepth(2.6);
    groove.lineStyle(1.2,hex,.22);
    for(let yy=maxTop;yy<maxBot;yy+=14){
      const ye=Math.min(maxBot,yy+6);
      groove.lineBetween(st.x-st.w/2+2,yy,st.x-st.w/2+2,ye);
      groove.lineBetween(st.x+st.w/2-2,yy,st.x+st.w/2-2,ye);
    }
    for(let xx=st.x-st.w/2+2;xx<st.x+st.w/2-2;xx+=12){
      groove.lineBetween(xx,maxTop,Math.min(st.x+st.w/2-2,xx+6),maxTop);
    }
    /* 地緣極淡石縫刻痕（去掉藍黃亮色短橫條，避免看起來像破圖） */
    const rim=s.add.graphics().setDepth(3.3);
    rim.fillStyle(0x1b2236,.75).fillRect(st.x-st.w/2,maxBot-4,st.w,5);

    const mid=isStar?null:s.add.tileSprite(st.x,st.bottomY,st.w,1,"r-stone-moon-mid").setOrigin(.5,0).setDepth(3.8).setVisible(false);
    const cap=img(capKey,st.x,st.topY,st.w,44,4.0).setOrigin(.5,0).setVisible(false);

    /* 實時物理站台（每格隨 curTop 更新） */
    const z=s.add.zone(st.x,st.topY+10,st.w,20);s.physics.add.existing(z,true);
    const obj={
      id:sid,door:st.door,x:st.x,w:st.w,role:st.role,isStar,
      curTop:st.topY,curBottom:st.bottomY,targetTop:st.topY,targetBottom:st.bottomY,
      blocks:st.blocks,speed:0,pausedByHead:false,bumpCd:0,
      cap,mid,zone:z,groove,rim
    };
    (s.platformColliders||(s.platformColliders=[])).push(
      s.physics.add.collider(s.hero,z,null,()=>obj.curBottom-obj.curTop>10&&s.hero.body.velocity.y>=-20&&s.hero.body.bottom<=obj.curTop+18)
    );
    stoneObjs[sid]=obj;
  }
  function paintStone(o){
    const h=Math.max(0,o.curBottom-o.curTop);
    const capSrcH=o.isStar?Math.min(Math.max(h,0),54):42;
    if(h<=6){
      o.cap.setVisible(false);if(o.mid)o.mid.setVisible(false);
      o.zone.setPosition(o.x,GROUND_Y+40);o.zone.body.updateFromGameObject();
      return;
    }
    const ch=Math.min(h,capSrcH);
    o.cap.setVisible(true).setPosition(o.x,o.curTop).setDisplaySize(o.w,ch);
    if(o.mid){
      const mh=Math.max(0,h-ch);
      if(mh>2){
        o.mid.setVisible(true).setPosition(o.x,o.curTop+ch).setSize(o.w,mh).setTileScale(o.w/180);
      }else o.mid.setVisible(false);
    }
    o.zone.setPosition(o.x,o.curTop+10);o.zone.body.updateFromGameObject();
  }
  for(const o of Object.values(stoneObjs))paintStone(o);
  function stoneTargetFor(sid,st){
    const map=PuzzleGates.stoneStates(st),t=map[sid];if(!t)return null;
    const free=replyFree(room,board)||PuzzleGates.solved(st);
    const sDef=def.doors[t.door]?.stones.find(x=>x.id===sid);
    /* 房間已解開（或舊存檔已點亮）後，收合原本閉合時擋路的石門，避免打贏守衛回房後被困在右半邊 */
    if(free&&(sDef?.blocksWhenClosed||t.blocks)){
      return {...t,topY:GROUND_Y,bottomY:GROUND_Y,blocks:false};
    }
    return t;
  }
  function setStoneTargets(st,instant=false){
    for(const sid of Object.keys(stoneObjs)){
      const o=stoneObjs[sid],t=stoneTargetFor(sid,st);if(!t)continue;
      const dist=Math.max(Math.abs(t.topY-o.curTop),Math.abs(t.bottomY-o.curBottom));
      o.targetTop=t.topY;o.targetBottom=t.bottomY;o.blocks=t.blocks;
      /* 800ms 內到達定高（設計稿 ≤1 秒） */
      o.speed=Math.max(120,dist/0.75);
      o.pausedByHead=false;
      if(instant){o.curTop=t.topY;o.curBottom=t.bottomY;paintStone(o)}
    }
  }

  /* ---- 吊橋／永久石橋（bridge.webp＋未放下時的虛線預告） ---- */
  const bridgeObjs={};
  for(const [bid,br] of Object.entries(def.bridges||{})){
    const bw=br.x2-br.x1,bcx=(br.x1+br.x2)/2;
    const ghost=s.add.graphics().setDepth(2.9);
    ghost.lineStyle(2,0xf59e0b,.4);
    for(let xx=br.x1;xx<br.x2;xx+=14)ghost.lineBetween(xx,br.y+4,Math.min(br.x2,xx+7),br.y+4);
    const im=s.textures.exists("r-bridge")
      ?s.add.image(bcx,br.y-2,"r-bridge").setOrigin(.5,0).setDisplaySize(bw,26).setDepth(4.0)
      :s.add.rectangle(bcx,br.y+8,bw,14,0xb45309).setDepth(4.0);
    const z=s.add.zone(bcx,br.y+10,bw+4,20);s.physics.add.existing(z,true);
    const bo={id:bid,br,im,ghost,zone:z,down:!!initState.bridges[bid]};
    im.setVisible(bo.down);ghost.setVisible(!bo.down);
    (s.platformColliders||(s.platformColliders=[])).push(
      s.physics.add.collider(s.hero,z,null,()=>bo.down&&s.hero.body.velocity.y>=-20&&s.hero.body.bottom<=br.y+16)
    );
    bridgeObjs[bid]=bo;
  }
  function syncBridges(st){
    const free=replyFree(room,board);
    for(const [bid,bo] of Object.entries(bridgeObjs)){
      const on=free||!!st.bridges[bid];
      bo.down=on;bo.im.setVisible(on);bo.ghost.setVisible(!on);
    }
  }

  /* ---- 出口鐵閘（銳利垂直鐵矛欄＋鑄鐵橫樑與鉚釘，不壓扁原圖成木梯；關閉時真實擋住去路） ---- */
  function drawIronPortcullis(x,bottomY,h){
    const gw=56,hw=gw/2,g=s.add.graphics({x,y:bottomY}).setDepth(5.8);
    /* 半透明暗底陰影襯出欄杆立體感 */
    g.fillStyle(0x070a14,.28).fillRect(-hw+4,-h+4,gw-8,h-4);
    /* 外框側柱 */
    g.fillStyle(0x1f2736,1).fillRect(-hw,-h,6,h-4).fillRect(hw-6,-h,6,h-4);
    g.fillStyle(0x52627c,.9).fillRect(-hw+1,-h,2,h-4).fillRect(hw-5,-h,2,h-4);
    /* 5 根垂直尖矛鐵欄 */
    for(const bx of [-18,-9,0,9,18]){
      g.fillStyle(0x283244,1).fillRect(bx-2.5,-h+6,5,h-22);
      g.fillStyle(0x9fb2cc,.85).fillRect(bx-1.5,-h+6,1.5,h-22);
      g.fillStyle(0x111622,1).fillRect(bx+1,-h+6,1.5,h-22);
      /* 尖頭矛尖 */
      g.fillStyle(0x4a5b75,1).fillTriangle(bx-4,-16,bx+4,-16,bx,0);
      g.fillStyle(0xb7c9e0,.8).fillTriangle(bx-2.5,-16,bx,-16,bx,-2);
    }
    /* 上下兩道鑄鐵橫樑＋鉚釘 */
    for(const ry of [-h+14,-Math.round(h*.48)]){
      g.fillStyle(0x1a2130,1).fillRect(-hw-2,ry-7,gw+4,14);
      g.fillStyle(0x6e829e,.85).fillRect(-hw-1,ry-6,gw+2,2.5);
      g.fillStyle(0x0b0f18,.95).fillRect(-hw-1,ry+4.5,gw+2,2.5);
      for(const rx of [-22,-9,0,9,22]){
        g.fillStyle(0xb4c6dc,.9).fillCircle(rx,ry,2);
        g.fillStyle(0x141a26,.9).fillCircle(rx+.6,ry+.6,1.1);
      }
    }
    /* 頂端石楣壓樑 */
    g.fillStyle(0x2c3448,1).fillRect(-hw-6,-h-6,gw+12,10);
    g.fillStyle(0x7c8ca8,.6).fillRect(-hw-6,-h-6,gw+12,2);
    return g;
  }
  const gateObjs={},gateUp=g=>board===3?96:GROUND_Y-g.h+34;
  const gateOpen=(gid)=>!!initState.gates[gid]||replyBypass(board);
  for(const [gid,g] of Object.entries(def.gates||{})){
    const im=drawIronPortcullis(g.x,GROUND_Y+4,g.h);
    const go={id:gid,g,im,open:gateOpen(gid)};
    if(go.open)im.setY(gateUp(g));
    room.walls.push({x:g.x,half:18,solid:true,art:{o:im,top:-g.h,bottom:0},shake:()=>Barrier.shake(s,im),on:()=>!go.open});
    gateObjs[gid]=go;
  }
  function syncGates(st,instant=false){
    const free=replyFree(room,board);
    for(const [gid,go] of Object.entries(gateObjs)){
      const on=free||!!st.gates[gid];if(go.open===on&&!instant)continue;
      go.open=on;const ty=on?gateUp(go.g):GROUND_Y+4;
      if(instant||calm())go.im.setY(ty);
      else s.tweens.add({targets:go.im,y:ty,duration:520,ease:"Quad.InOut"});
    }
  }

  /* ---- 頂部踏板（第 7 房月石頂壓觸發橋扣；pedal-up／down.webp） ---- */
  const plateObjs={};
  for(const [pid,pl] of Object.entries(def.plates||{})){
    const im=s.textures.exists("r-pedal-up")
      ?s.add.image(pl.x,pl.y,"r-pedal-up").setDisplaySize(90,20).setDepth(4.2)
      :null;
    const g=im?null:s.add.graphics({x:pl.x,y:pl.y}).setDepth(4.2);
    plateObjs[pid]={pl,im,g};
  }
  function syncPlates(st){
    for(const [pid,po] of Object.entries(plateObjs)){
      const on=PuzzleGates.platePowered(def,st,pid);
      if(po.im){
        po.im.setTexture(on&&s.textures.exists("r-pedal-down")?"r-pedal-down":"r-pedal-up").setTint(on?0xb8ffcf:0xffffff);
      }else if(po.g){
        po.g.clear();
        po.g.fillStyle(on?0x4ade80:0x475569,1).fillRoundedRect(-32,-6,64,12,4);
      }
    }
  }

  /* ---- 移台（房 8 兩段移台，垂直移動並載著主角走） ---- */
  const platObjs={};
  for(const [pid,mp] of Object.entries(def.movingPlatforms||{})){
    const track=s.add.graphics().setDepth(2.7);
    track.lineStyle(3,0x9d7ce8,.35);
    const minY=Math.min(mp.posA.y,mp.posB.y),maxY=Math.max(mp.posA.y,mp.posB.y);
    for(let yy=minY;yy<maxY;yy+=16)track.lineBetween(mp.posA.x,yy,mp.posA.x,Math.min(maxY,yy+8));
    const initPos=initState.plats[pid]==="b"?mp.posB:mp.posA;
    /* 使用手繪 mover.webp 浮台 */
    let bar;
    if(s.textures.exists("r-mover")){
      bar=s.add.image(initPos.x,initPos.y+8,"r-mover").setDisplaySize(mp.w,26).setDepth(4.1);
    }else{
      bar=s.add.graphics({x:initPos.x,y:initPos.y}).setDepth(4.1);
      bar.fillStyle(0x523a78,1).fillRoundedRect(-mp.w/2,-2,mp.w,20,5);
    }
    /* 若對應把手就站在移台同一個 X（如房 7），不重複畫第二塊「升降移台」字牌 */
    const sameSpot=def.handles.some(h=>h.kind==="platform"&&h.target===pid&&Math.abs(h.x-mp.posA.x)<60);
    const lbl=s.add.text(initPos.x,initPos.y-8,mp.label,{
      fontFamily:FLOAT_FONT,fontSize:"11px",fontStyle:"bold",color:"#e9d8ff",stroke:"#080b18",strokeThickness:3
    }).setOrigin(.5,1).setDepth(4.3).setVisible(!sameSpot);
    const z=s.add.zone(initPos.x,initPos.y+10,mp.w+4,20);s.physics.add.existing(z,true);
    const po={id:pid,mp,x:initPos.x,curY:initPos.y,targetY:initPos.y,bar,lbl,zone:z};
    (s.platformColliders||(s.platformColliders=[])).push(
      s.physics.add.collider(s.hero,z,null,()=>s.hero.body.velocity.y>=-20&&s.hero.body.bottom<=po.curY+18)
    );
    platObjs[pid]=po;
  }
  function setPlatTargets(st){
    for(const [pid,po] of Object.entries(platObjs)){
      po.targetY=(st.plats[pid]==="b"?po.mp.posB:po.mp.posA).y;
    }
  }

  /* ---- 房 8 安全點燈柱（safe-lamp.webp） ---- */
  const safeObjs=[];
  if(def.chase){
    for(const sp of def.chase.safePoints){
      const im=s.textures.exists("r-safe-lamp")
        ?s.add.image(sp.x,GROUND_Y+4,"r-safe-lamp").setOrigin(.5,1).setDisplaySize(40,110).setDepth(3.1)
        :null;
      const g=im?null:s.add.graphics({x:sp.x,y:GROUND_Y+4}).setDepth(3.1);
      const glow=s.add.image(sp.x,GROUND_Y-86,"dress-glow").setBlendMode(Phaser.BlendModes.ADD).setTint(0x2dd4bf).setScale(1.1).setAlpha(0).setDepth(3.2);
      safeObjs.push({sp,im,g,glow});
    }
  }
  function syncSafeLamps(st){
    for(const o of safeObjs){
      const on=o.sp.requiresClosed.every(d=>st.closed.includes(d));
      if(o.im)o.im.setTint(on?0xffffff:0x66758f);
      else if(o.g){
        o.g.clear();
        o.g.fillStyle(0x283640,1).fillRect(-4,-48,8,48);
        o.g.fillStyle(on?0x2dd4bf:0x475569,on?.95:.6).fillCircle(0,-50,9);
      }
      o.glow.setAlpha(on?.55:0);
    }
  }

  /* ---- 房 8 墨影追逐 ---- */
  let chaseOn=false,chasePaused=false,chaseElapsed=0,catches=0,shadowX=def.chase?.shadowStartX??20;
  let shadowSprite=null,shadowAura=null,shadowPauseTag=null;
  if(def.chase){
    shadowAura=s.add.ellipse(shadowX,GROUND_Y-76,96,158,0x7e22ce,.34).setBlendMode(Phaser.BlendModes.ADD).setDepth(7.8).setVisible(false);
    shadowSprite=s.textures.exists("r-foe")
      ?s.add.image(shadowX,GROUND_Y+4,"r-foe").setOrigin(.5,1).setDepth(8.0).setVisible(false)
      :s.add.rectangle(shadowX,GROUND_Y-72,56,144,0x4c1d95).setDepth(8.0).setVisible(false);
    if(s.textures.exists("r-foe"))shadowSprite.setScale(158/shadowSprite.height);
    shadowPauseTag=s.add.text(shadowX,GROUND_Y-168,"暫停",{
      fontFamily:FLOAT_FONT,fontSize:"13px",fontStyle:"bold",color:"#fde68a",stroke:"#080614",strokeThickness:4,
      backgroundColor:"rgba(24,14,42,.88)",padding:{x:5,y:1}
    }).setOrigin(.5,1).setDepth(8.6).setVisible(false);
    ReplyChaseUI.show(false,0,()=>{
      chaseOn=!chaseOn;
      if(chaseOn){
        chaseElapsed=0;catches=0;shadowX=def.chase.shadowStartX;
        room.say0("墨影開始追來了！隨時可按左上角關閉追逐；關門時它會暫停。");
      }else{
        shadowSprite.setVisible(false);shadowAura.setVisible(false);shadowPauseTag.setVisible(false);
        room.say0("追逐已關閉，可以安心解開機關。");
      }
      ReplyChaseUI.update(chaseOn,catches);
    });
    const oldDispose=room.dispose?.bind(room);
    room.dispose=opts=>{ReplyChaseUI.hide();return oldDispose?.(opts)};
    s.events.once("shutdown",()=>ReplyChaseUI.hide());
  }
  function highestSafePoint(st){
    const pts=def.chase.safePoints.filter(sp=>sp.requiresClosed.every(d=>st.closed.includes(d)));
    return pts[pts.length-1]||def.chase.safePoints[0];
  }

  /* ---- v92 上層封印（第 7 房）：看得見的光柵；開不開跟把手能不能按是同一份判斷（PuzzleGates.sealedAreas） ---- */
  const SEAL_LIP=14; /* 連台面厚度一起擋：從下面跳不穿 */
  const seals=(def.seals||[]).map(q=>{
    const w=q.x2-q.x1,top=132,g=s.add.graphics().setDepth(6.0).setVisible(false);
    g.fillStyle(0x6d4fc4,.07).fillRect(q.x1,top,w,46);
    g.fillStyle(0x6d4fc4,.18).fillRect(q.x1,top+46,w,q.y-top-46);
    for(let x=q.x1+10;x<q.x2-4;x+=20){
      g.lineStyle(3,0xb9a2ff,.6).lineBetween(x,top+40,x,q.y);
      g.fillStyle(0xe9deff,.9).fillTriangle(x-4,top+40,x+4,top+40,x,top+28);
    }
    for(const y of [top+64,q.y-3])g.lineStyle(4,0xc9b8ff,.9).lineBetween(q.x1,y,q.x2,y);
    g.lineStyle(2,0xc9a227,.9).strokeRect(q.x1+1,q.y-8,w-2,SEAL_LIP+6);
    const tag=q.id==="pad"?null:s.add.text((q.x1+q.x2)/2,q.y-42,"封住了",{fontFamily:FLOAT_FONT,fontSize:"15px",fontStyle:"bold",
      color:"#efe3ff",stroke:"#140c2a",strokeThickness:5}).setOrigin(.5).setDepth(6.05).setVisible(false);
    return {...q,g,tag};
  });
  let sealFor=null,shut=[],sealTold=-1e9;
  function syncSeals(st){
    const free=replyFree(room,board);
    if(sealFor!==st||free){sealFor=st;shut=free?[]:PuzzleGates.sealedAreas(st).map(q=>q.id)}
    for(const o of seals){const on=shut.includes(o.id);o.g.setVisible(on);o.tag?.setVisible(on)}
  }
  /* 物理步裡擋：從左右來的退回那一側；從下面跳上來、或人本來就在裡面的壓回台面下 */
  function holdSeals(){
    const b=s.hero?.body;if(!b||room._disposed||s.dead)return;
    let hit=false;
    for(const o of seals){
      if(!shut.includes(o.id))continue;
      const low=o.y+SEAL_LIP,w=b.width,x=b.position.x,y=b.position.y,px=b.prev.x,py=b.prev.y;
      if(y>=low-.5)continue;
      const crossed=px+w<=o.x1&&x>=o.x2||px>=o.x2&&x+w<=o.x1;
      if(!crossed&&(x+w<=o.x1||x>=o.x2))continue;
      if(py<low-1&&px+w<=o.x1+1){b.position.x=o.x1-w;b.setVelocityX(Math.min(0,b.velocity.x))}
      else if(py<low-1&&px>=o.x2-1){b.position.x=o.x2;b.setVelocityX(Math.max(0,b.velocity.x))}
      else{b.position.y=low;b.setVelocityY(Math.max(0,b.velocity.y))}
      b.updateCenter();hit=true;
    }
    if(hit&&s.time.now-sealTold>1800){sealTold=s.time.now;room.say0("這一層還封著。下面的機關接通了，封印才會散開。")}
  }
  const sealWorld=seals.length?s.physics.world:null;
  if(sealWorld){syncSeals(initState);sealWorld.on("worldstep",holdSeals)}

  /* ---- 出口石門（解開才顯現柔和淡綠光暈，邊緣漸淡不蓋住門牌與門） ---- */
  const exitZ=def.zones[def.exitZone];
  const exitGlow=s.add.image(exitZ.x,GROUND_Y-86,"dress-glow").setBlendMode(Phaser.BlendModes.ADD).setTint(0x6ee7b7).setScale(2.8,4.0).setAlpha(.28).setDepth(2.8).setVisible(PuzzleGates.solved(initState));
  /* 窄房（如房 2 寬 1080）右側補上暗色石牆，避免寬畫面右緣出現空隙 */
  if(def.width<1170){
    const gw=1170-def.width;
    s.add.rectangle(def.width+gw/2,GROUND_Y/2,gw,GROUND_Y+70,0x0c0f1e).setDepth(1.5);
  }

  syncBeams(initState);syncFrames(initState);syncSafeLamps(initState);syncBridges(initState);syncGates(initState,true);syncPlates(initState);setStoneTargets(initState,true);

  /* ---- 唯讀測試與檢核接口 ---- */
  room.replyState={
    get stones(){return Object.fromEntries(Object.entries(stoneObjs).map(([k,o])=>[k,{curTop:Math.round(o.curTop),targetTop:Math.round(o.targetTop),pausedByHead:o.pausedByHead,blocks:o.blocks}]))},
    get plats(){return Object.fromEntries(Object.entries(platObjs).map(([k,o])=>[k,{curY:Math.round(o.curY),targetY:Math.round(o.targetY)}]))},
    get openStack(){return [...curState.openStack]},
    get chaseOn(){return chaseOn},
    get chasePaused(){return chasePaused},
    get catches(){return catches},
    get shadowX(){return Math.round(shadowX)},
    get safePoint(){return def.chase?highestSafePoint(curState).id:null},
    toggleChase(on){
      if(!def.chase)return;
      chaseOn=!!on;
      if(chaseOn){chaseElapsed=0;catches=0;shadowX=def.chase.shadowStartX}
      else{shadowSprite?.setVisible(false);shadowAura?.setVisible(false);shadowPauseTag?.setVisible(false)}
      ReplyChaseUI.update(chaseOn,catches);
    },
    advanceShadow(dx){if(chaseOn)shadowX+=dx},
    /* 測試輔助：設天花板上限驗證碰頂暫停 */
    _ceilOverride:null
  };

  function shakeObject(target){
    if(!target)return;
    const ox=target.x;
    s.tweens.add({targets:target,x:ox+8,duration:55,yoyo:true,repeat:4,onComplete:()=>target.setX(ox)});
  }

  return {
    arrive:()=>{},
    dispose:()=>sealWorld?.off("worldstep",holdSeals),
    chasing:()=>chaseOn,
    control(id,ctlDef){
      const h=def.handles.find(x=>x.action===id);
      const isClose=h?.kind==="close",isPlat=h?.kind==="platform",isBr=h?.kind==="bridge",isGt=h?.kind==="gate",x=ctlDef.x??h?.x??200;
      const base=(ctlDef.base??GROUND_Y)+4;
      const leverKey=isClose?"r-shut-lever":"r-open-lever";
      const tint=isPlat?0xd8b4fe:isBr?0xfcd34d:isGt?0x6ee7b7:null;
      const im=img(leverKey,x,base,62,80,6.3).setOrigin(.5,1);
      if(tint)im.setTint(tint);
      if(isClose){
        /* 關門機關本身的斜紋標示（直接畫在把手上，無額外重複字牌） */
        const sl=s.add.graphics({x,y:base-44}).setDepth(6.45);
        sl.lineStyle(5,0x140b10,.9).lineBetween(-14,16,14,-16);
        sl.lineStyle(2.5,0xff7585,1).lineBetween(-14,16,14,-16);
      }else if(!h||h.kind!=="open"){
        room.plate(x,base-82,h?.label||id);
      }
      leverObjs[id]=im;
      return {
        glowAt:[x,base-52],
        why:st=>{
          if(h?.kind==="open"&&st.openStack.includes(h.target))return "這扇門已經開著了，先去別處找關門處。";
          if(h?.kind==="close"&&!st.openStack.includes(h.target))return "這扇門還沒開，不必關。";
          if(h?.kind==="bridge")return "踏板還沒被月紋石壓住，橋扣解不開。";
          return "現在還夠不到這個把手，先走過去或調整石頭。";
        }
      };
    },
    change(action,before,after){
      curState=after;
      syncBeams(after);syncFrames(after);syncSafeLamps(after);syncBridges(after);syncGates(after);syncPlates(after);
      setStoneTargets(after);setPlatTargets(after);
      if(PuzzleGates.solved(after))exitGlow.setVisible(true);
    },
    play(run,after,action){
      curState=after;
      const anim=run.anim||{};
      if(anim.outcome==="wrong-shake"||anim.outcome==="wrong-highlight"){
        zoneSfx("order-wrong");
        shakeObject(leverObjs[action]);
        shakeObject(frameObjs[action]?.frame);
        s.fxShake(220,.003);
        syncFrames(after);
        room.say0(anim.outcome==="wrong-highlight"
          ?"順序不對！發黃圈的那一扇門還開著，先去關它。"
          :"關錯順序了！要照開門的相反順序關。");
        return Math.min(500,anim.durationMs||400);
      }
      if(anim.kind==="open"){
        zoneSfx("gate-open");zoneSfx("stone-grow");
        if(board===2)replyNote(0);
      }else if(anim.kind==="close"){
        zoneSfx("gate-shut");zoneSfx("stone-shrink");
        if(run.pauseShadow){chasePaused=true;shadowPauseTag?.setVisible(chaseOn)}
        if(board===2)replyNote(3);
      }else if(anim.kind==="platform"||anim.kind==="bridge"||anim.kind==="gate"){
        zoneSfx("gate-valve");
      }
      if(leverObjs[action])s.tweens.add({targets:leverObjs[action],angle:{from:0,to:20},duration:160,yoyo:true});
      syncBeams(after);syncFrames(after);syncSafeLamps(after);syncBridges(after);syncGates(after);syncPlates(after);
      setStoneTargets(after);setPlatTargets(after);
      return Math.min(1200,anim.durationMs||800);
    },
    done(run,after){
      curState=after;
      chasePaused=false;shadowPauseTag?.setVisible(false);
      if(PuzzleGates.solved(after)){
        exitGlow.setVisible(true);
        if(board===8)replyNote(1);
      }
      syncBeams(after);syncFrames(after);syncSafeLamps(after);syncBridges(after);syncGates(after);syncPlates(after);
    },
    solved(){
      exitGlow.setVisible(true);
      syncBeams(curState);syncFrames(curState);syncSafeLamps(curState);syncBridges(curState);syncGates(curState,true);syncPlates(curState);setStoneTargets(curState,true);
    },
    demo(action){
      const h=def.handles.find(x=>x.action===action);if(!h)return;
      const ring=s.add.circle(h.x,GROUND_Y-44,42,0xffe066,.15).setStrokeStyle(3,0xffe066,.95).setDepth(8.8);
      s.tweens.add({targets:ring,scale:{from:.8,to:1.25},alpha:{from:.95,to:0},duration:900,onComplete:()=>ring.destroy()});
    },
    update(time,dt,host){
      const sec=Math.min(.05,(dt||16)/1000);
      const hero=s.hero,hb=hero.body;

      if(seals.length)syncSeals(host.state);

      /* 1. 石頭平滑升降＋抬起主角＋碰頂暫停＋側邊退路 */
      for(const o of Object.values(stoneObjs)){
        if(o.bumpCd>0)o.bumpCd-=sec;
        const diff=o.targetTop-o.curTop;
        if(Math.abs(diff)>.5){
          const step=Math.sign(diff)*Math.min(Math.abs(diff),o.speed*sec);
          const rising=step<0;
          const onTop=hb&&Math.abs(hero.x-o.x)<=o.w/2+12&&Math.abs(hb.bottom-o.curTop)<=18&&hb.velocity.y>=-20;
          if(rising&&onTop){
            const ceil=room.replyState._ceilOverride??REPLY_CEIL_Y;
            if(hb.top+step<=ceil){
              o.pausedByHead=true;
              if(o.bumpCd<=0){o.bumpCd=.6;s.fxDust(hero.x,hb.top,.5,.35)}
            }else{
              o.pausedByHead=false;
              o.curTop+=step;
              hero.y+=step;s.syncHeroBody();
              paintStone(o);
            }
          }else{
            o.pausedByHead=false;
            o.curTop+=step;
            paintStone(o);
          }
        }else{
          o.pausedByHead=false;
          if(o.curTop!==o.targetTop){o.curTop=o.targetTop;paintStone(o)}
        }
        /* bottom 同步移動（星石浮起清出下層） */
        const bdiff=o.targetBottom-o.curBottom;
        if(Math.abs(bdiff)>.5){
          o.curBottom+=Math.sign(bdiff)*Math.min(Math.abs(bdiff),o.speed*sec);
          paintStone(o);
        }
        /* 阻擋型石頭側面擋人（解開或已點亮後不再卡住折返路徑） */
        const freeNow=replyFree(room,board)||PuzzleGates.solved(curState);
        if(hb&&o.blocks&&!freeNow&&o.curBottom-o.curTop>46){
          const insideY=hb.bottom>o.curTop+18&&hb.top<o.curBottom-6;
          const half=o.w/2+hb.halfWidth;
          if(insideY&&Math.abs(hero.x-o.x)<half){
            hero.x=hero.x<o.x?o.x-half:o.x+half;
            hb.setVelocityX(0);s.syncHeroBody();
          }
        }
      }

      /* 2. 靜態石牆側面擋人（高於牆頂才可通過） */
      if(hb){
        for(const wb of wallBodies){
          if(hb.bottom>wb.top+16&&hero.x+hb.halfWidth>wb.x1&&hero.x-hb.halfWidth<wb.x2){
            const mid=(wb.x1+wb.x2)/2;
            hero.x=hero.x<mid?wb.x1-hb.halfWidth:wb.x2+hb.halfWidth;
            hb.setVelocityX(0);s.syncHeroBody();
          }
        }
      }

      /* 3. 房 8 移台平滑移動＋載著主角走 */
      for(const po of Object.values(platObjs)){
        const diff=po.targetY-po.curY;
        if(Math.abs(diff)>.5){
          const step=Math.sign(diff)*Math.min(Math.abs(diff),160*sec);
          const onPlat=hb&&Math.abs(hero.x-po.x)<=po.mp.w/2+10&&Math.abs(hb.bottom-po.curY)<=18&&hb.velocity.y>=-20;
          po.curY+=step;
          po.bar.setY(po.bar.type==="Image"?po.curY+8:po.curY);po.lbl.setY(po.curY-8);
          po.zone.setPosition(po.x,po.curY+10);po.zone.body.updateFromGameObject();
          if(onPlat){hero.y+=step;s.syncHeroBody()}
        }
      }

      /* 4. 房 8 掉落缺口安全拉回（永不卡死） */
      if(room.key==="reply-8"&&hb&&hero.y>GROUND_Y+45&&!room.passage?.riding&&room.openPits().some(p=>hero.x>p.from&&hero.x<p.to)){
        const safe=hero.x<420?195:hero.x<960?865:1185;
        hero.x=safe;hero.y=GROUND_Y-8;hb.setVelocity(0,0);s.syncHeroBody();
      }

      /* 5. 同步邏輯站位（站在某個可達把手的 zone 旁時更新 zone，不改規則） */
      if(!host.running&&hb&&!s.dead){
        const reach=PuzzleGates.reachableZones(host.state);
        for(const h of def.handles){
          const zy=def.zones[h.zone].y;
          if(reach.has(h.zone)&&Math.abs(hero.x-h.x)<=60&&Math.abs(hb.bottom-zy)<=44){
            if(host.state.zone!==h.zone){host.place(h.zone);curState=host.state}
            break;
          }
        }
      }

      /* 6. 房 8 墨影追逐（開著時速度 0.7×240，關門演出暫停，抓到 3 次自動關） */
      if(def.chase&&chaseOn){
        chaseElapsed+=sec;
        shadowSprite.setVisible(true);shadowAura.setVisible(true);
        if(!chasePaused&&chaseElapsed>def.chase.startDelaySec*.25){
          const spd=def.chase.baseHeroSpeed*def.chase.speedMul;
          shadowX=Math.min(hero.x+20,shadowX+spd*sec);
        }
        shadowSprite.setPosition(shadowX,GROUND_Y+4);
        shadowAura.setPosition(shadowX,GROUND_Y-76).setAlpha(chasePaused?.16:.34+Math.sin(time/180)*.08);
        shadowPauseTag.setPosition(shadowX,GROUND_Y-168).setVisible(chasePaused);
        if(!chasePaused&&Math.abs(hero.x-shadowX)<44){
          catches+=1;
          const sp=highestSafePoint(curState);
          hero.x=sp.x;hero.y=sp.y-2;hb?.setVelocity(0,0);s.syncHeroBody();
          shadowX=Math.max(20,sp.x-180);
          s.fxShake(260,.005);s.fxRing(sp.x,sp.y-40,0x99f6e4,1.2);
          if(catches>=def.chase.maxCatchesAutoDisable){
            chaseOn=false;shadowSprite.setVisible(false);shadowAura.setVisible(false);shadowPauseTag.setVisible(false);
            room.say0("被墨影追上 3 次了，追逐已自動關閉！已關好的門都保留著。");
          }else{
            room.say0(`被墨影追上了（${catches}/3）！已回到安全點，關好的門都還在。`);
          }
          ReplyChaseUI.update(chaseOn,catches);
        }
      }
    }
  };
}

/* ===== 專用零件：回信室石門、NPC、破石板、裂牆石縫、寶箱 ===== */
function replyNpcPart(room,d){
  const s=room.s,B=GROUND_Y+4;
  s.add.ellipse(d.x,B+2,70,12,0x000000,.42).setDepth(3);
  const im=s.textures.exists("r-npc")?s.add.image(d.x,B,"r-npc").setOrigin(.5,1).setDepth(8.2):null;
  if(im)im.setScale(164/im.height);
  room.plate(d.x,B-178,"抄寫師");
  let idx=0;
  const lines=["月門開了石頭會長高，過去後記得從另一側關掉！","開了兩道門，要照相反順序關才收得回去。","右邊的石板就是少了收尾符文撐爆的，往右邊開始吧。"];
  return {r:68,mark:()=>idx?"seen":"new",
    use:()=>{room.say("抄寫師","assets/hd73/reply-face.webp",[lines[idx%lines.length]]);idx++;playCue("npc-talk")},
    update:()=>{if(im)im.setFlipX(s.hero.x>d.x)}};
}
function replySlabPart(room,d){
  const s=room.s,B=GROUND_Y+4;
  if(s.textures.exists("r-slab-burst"))s.add.image(d.x,B,"r-slab-burst").setOrigin(.5,1).setDisplaySize(160,200).setDepth(4.2);
  else if(s.textures.exists("r-slab"))s.add.image(d.x,B,"r-slab").setOrigin(.5,1).setScale(.34).setDepth(4.2);
  room.plate(d.x,B-208,"撐爆的石板");
  return {r:60,mark:()=>"seen",use:()=>{replyNote(2);room.say0("這塊石板少了收尾符文，後面的字全變大把它撐裂了！")}};
}
function replyCrackPart(room,d){
  const s=room.s,B=GROUND_Y+4,x=d.x;
  let face=null;
  if(s.textures.exists("r-crack"))face=s.add.image(x,B,"r-crack").setOrigin(.5,1).setDisplaySize(60,150).setDepth(6.1);
  else if(s.textures.exists("r-crack-wall"))face=s.add.image(x,B,"r-crack-wall").setOrigin(.5,1).setDisplaySize(102,210).setDepth(6.1);
  room.plate(x+6,B-220,"變霧穿過");
  room.walls.push({x,half:14,solid:true,art:face,on:()=>s.form!=="霧"&&s.hero.x>x});
  return {r:68,mark:()=>"seen",use:()=>room.say0("石縫很窄，變成霧也許穿得過去。")};
}
function replyAmbushPart(room,d){
  const s=room.s;let triggered=false;
  return {r:0,update:()=>{
    if(triggered||room.opened(d.flag)||Math.abs(s.hero.x-(d.triggerX||600))>=420)return;
    triggered=true;
    if(FOES.off){room.solve(d.flag);return}
    room.lockAmbush({flag:d.flag,mobs:d.mobs||[[520,"grimoire"],[780,"gargoyle"]],say:"墨水庫裡的飛書與石像鬼撲上來了！打退牠們，門就會開。",clearText:"怪物打退了，門開了。"});
  }};
}
function replyChestPart(room,d){
  const s=room.s,open=()=>zoneWorld(room.zoneId).chests.includes(d.id),base=d.base??GROUND_Y;
  const im=s.add.image(d.x,base+4,open()?"z-chest-open":"z-chest-shut").setOrigin(.5,1).setDisplaySize(72,62).setDepth(6.4);
  return {r:56,mark:()=>open()?"seen":"new",use:()=>{
    if(open()){room.say0("寶箱已經空了。");return}
    zoneWorld(room.zoneId).chests.push(d.id);
    if(s.textures.exists("z-chest-open"))im.setTexture("z-chest-open").setDisplaySize(72,62);
    zoneSfx("chest-open");playCue("loot-get");s.fxRing(d.x,base-36,0xffd98a,1.5);s.fxPillar(d.x,.8);
    s.heal(Math.round(s.maxhp*.3),false);grantMoonShards(1,"寶箱",false);save(true);
    s.floatText(d.x,base-90,"月光碎片 +1","#ffe694",22,false,"rgba(10,12,28,.88)");s.drawHud();
  }};
}
function replyDecorPart(room){
  const s=room.s,B=GROUND_Y+4;
  if(s.textures.exists("r-crate")){
    s.add.image(500,B,"r-crate").setOrigin(.5,1).setDisplaySize(54,48).setDepth(3.4);
    s.add.image(552,B,"r-crate").setOrigin(.5,1).setDisplaySize(42,38).setDepth(3.3);
    s.add.image(880,B,"r-crate").setOrigin(.5,1).setDisplaySize(56,50).setDepth(3.4);
  }
  if(s.textures.exists("r-candle")){
    for(const cx of [310,610,940]){
      const c=s.add.image(cx,B,"r-candle").setOrigin(.5,1).setScale(.3).setDepth(3.5);
      s.add.image(cx,B-c.displayHeight+4,"dress-glow").setBlendMode(Phaser.BlendModes.ADD).setTint(0xffc97a).setScale(1.05).setAlpha(.52).setDepth(3.6);
    }
  }
  return {};
}
function replyDoorPart(room,d){
  const s=room.s,im=s.textures.exists("r-door")
    ?s.add.image(d.x,GROUND_Y+6,"r-door").setOrigin(.5,1).setDisplaySize(96,GROUND_Y+12)
    :s.add.rectangle(d.x,GROUND_Y+6,84,GROUND_Y+12,0x3b4060).setOrigin(.5,1);
  im.setDepth(6.5);
  const open=()=>room.opened(d.flag)||replyBypass(+d.flag.slice(6));
  if(open())im.setVisible(false);
  room.walls.push({x:d.x,half:40,solid:true,art:im,on:()=>!open()});
  return {solved:(flag,now)=>{
    if(flag!==d.flag||!im.visible)return;
    if(now){im.setVisible(false);return}
    zoneSfx("gate-open");s.fxShake(360,.004);
    s.tweens.add({targets:im,y:-12,duration:820,ease:"Quad.InOut",onComplete:()=>{im.setVisible(false);s.fxDust(d.x,GROUND_Y+2,1.4,.7)}});
  }};
}

/* ===== 房間資料建構 ===== */
/* v95 繞過第 7 房的支線：飛頁長廊盡頭的裂牆一破（reply-wall），雙層交錯的石頭、閘門、出口都鬆開。
   不寫 reply-7，題目還是沒解過 */
const replySaved=flag=>!!Castle.world().zones["pro-05"]?.solved?.includes(flag); /* 只讀：問一聲不生出空紀錄 */
const replyBypass=board=>board===7&&replySaved("reply-wall");
const replyFree=(room,board)=>room.opened("reply-"+board)||replyBypass(board);

function replyGateRoom(board,bg,doorX,text,extraThings=[]){
  const def=PuzzleGates.ROOMS[board],key="reply-"+board;
  const gaps=board===8?[{from:290,to:420},{from:960,to:1090}]:[];
  const things=[
    {type:"puzzle",id:"next",logic:()=>ReplyGatesAdapter,board,flag:key,view:replyGateView,settle:220},
    ...def.handles.map(h=>({type:"ctl",id:h.action,x:h.x,base:h.floor===0?GROUND_Y:def.zones[h.zone].y,r:56})),
    ...extraThings,
    {type:"reply-door",id:"exit",x:doorX,flag:key}
  ];
  return {name:def.name,width:def.width,safe:true,bg,ledge:"stone",gaps,platforms:[],solve:key,hintBy:"抄寫師",
    doneGoal:board===8?"目標：往右進守衛房":board===2?"目標：往右進下一間":"目標：往右走",
    things,...text};
}

/* 守衛房：沿用 quest-rooms.js 墨影，只換場地與結算線索 */
function replyGuardData(){
  return guardData("pro-05",{platforms:ZONES.rooms["reply-9"].platforms,exit:90,startX:190,
    candles:[],
    scene:{center:{...QUEST_ROOMS["pro-05"].scene.center,tint:0x8e92b8}},
    talk:{exit:"回失控長廊",tipAsk:"走近墨影，頭上出現符號就按上。",tipPass:"考驗已通過：走近墨影按上，直接開戰。",
      tipWon:"墨影退散了。想再挑戰，走近按上就行。",retry:"再想一想",goalAsk:"目標：接受墨影的考驗",goalFight:"目標：迎戰墨影"},
    guard:{bg:"r-bg-front",exit:["reply-8","to-guard"],after:["回回信室看看","reply-8","to-guard"],notes:REPLY_NOTES,
      backlight:0xffc890,decor:[{key:"r-frame-moon",x:360,h:210,alpha:.85},{key:"r-frame-full",x:810,h:210,alpha:.85}]}});
}

/* ===== 註冊回信室分區（全 10 房依序接入） ===== */
if(typeof Castle!=="undefined"&&typeof PuzzleGates!=="undefined"&&typeof ZONES!=="undefined"&&typeof zoneControlPart==="function"&&typeof guardData==="function"){
  for(const [t,p] of [["reply-door",replyDoorPart],["reply-npc",replyNpcPart],["reply-slab",replySlabPart],
    ["reply-crack",replyCrackPart],["reply-chest",replyChestPart],["reply-decor",replyDecorPart],["reply-ambush",replyAmbushPart]]){
    Castle.registerPart(t,p);
  }
  Object.assign(ZONES.rooms,{
    "reply-1":{name:"抄寫前廳",width:1580,safe:true,padR:250,earlyFight:true,mobs:[[1150,"grimoire"],[1305,"gargoyle"]],entry:"to-trunk",bg:"r-bg-front",ledge:"stone",gaps:[],platforms:[],hints:[],
      goal:textTable(
        [()=>S.lit.includes("pro-05"),"目標：回信室已點亮，可自由探索或回上層迴廊"],
        [()=>zoneWorld("pro-05").solved.includes("reply-8"),"目標：到失控長廊盡頭的守衛房"],
        "目標：往右探索回信室"),
      intro:textTable(
        [()=>S.lit.includes("pro-05"),"石門都恢復平靜了，往右或回上層迴廊都可以。"],
        [()=>zoneWorld("pro-05").solved.includes("reply-8"),"失控長廊的機關收好了，往盡頭的守衛房去吧！"],
        "這裡是抄寫前廳，可以和抄寫師聊聊再往右走。"),
      things:[
        {type:"reply-npc",id:"npc",x:620},
        {type:"reply-slab",id:"slab",x:780},
        {type:"reply-chest",id:"reply-c1",x:920}
      ]},
    "reply-2":{...replyGateRoom(2,"r-bg-gate",1136,{
      goal:"目標：到右邊的出口",
      intro:"前面的石牆太高過不去。看看左邊的門和牆邊的石槽。",
      doneText:"石頭縮回了！右邊的門開了。",
      hints:[
        {at:40,text:"打開月門，注意房裡哪些石頭會跟著變化。"},
        {at:80,text:"翻過石牆後，出口前好像也有東西擋著。",glow:"next"},
        {at:120,text:"看好了，下一步按這裡。",glow:"next",demo:"next"}]}),
      /* v95 沒有升降籠：回主幹要往左走過這間房。解開後石牆右邊伸出一塊踏石，從這一側也翻得回去 */
      steps:[{x1:680,x2:740,top:380,when:"reply-2"}]},
    "reply-3":{...replyGateRoom(3,"r-bg-gate",1136,{
      afterMobs:{mobs:[[740,"grimoire"],[890,"gargoyle"]],range:[290,940]},
      goal:"目標：升起右邊的閘門",
      intro:"這間房好像有人忘了什麼，出口被擋住了。",
      doneText:"閘門升起了！天花板缺口下面伸出石台，往上通門中門。",
      doneGoal:"目標：踩著石台跳進天花板缺口",
      hints:[
        {at:40,text:"進房時已經有一道門開著，高處似乎有東西可以碰。"},
        {at:80,text:"石頭縮回去之後，右邊的閘門把手才走得到。",glow:"next"},
        {at:120,text:"看好了，下一步按這裡。",glow:"next",demo:"next"}]}),
      steps:[{x1:970,x2:1130,top:360},{x1:940,x2:1100,top:250},{x1:770,x2:930,top:140}].map(p=>({...p,when:"reply-3"})),
      entry:"to-reply2"},
    "reply-4":{...replyGateRoom(4,"r-bg-gate",36,{
      goal:"目標：拉起右邊的鎖閘，再從最左邊離開",
      intro:"高台分成兩段，中間還有吊橋沒放下。",
      doneText:"鎖閘拉起了！最左邊的出口也開了。",
      doneGoal:"目標：往左進下一間",
      hints:[
        {at:45,text:"看看橫樑上的燈，亮起的順序代表什麼？"},
        {at:90,text:"若關門沒反應，留意發黃圈的那一道。",glow:"next"},
        {at:135,text:"看好了，下一步按這裡。",glow:"next",demo:"next"}]}),entry:"to-reply3"},
    "reply-5":{...replyGateRoom(5,"r-bg-gate",36,{
      afterMobs:{mobs:[[610,"grimoire"],[760,"gargoyle"]],range:[280,1240]},
      goal:"目標：到對面的高台，再打開出口閘門",
      intro:"房裡有兩道不同的月門，各自連著不同的石頭。",
      doneText:"出口閘門開了！往左進下一間。",
      doneGoal:"目標：往左進下一間",
      hints:[
        {at:45,text:"新月和滿月刻紋對應各自的石頭，留意它們會停在哪裡。"},
        {at:90,text:"兩道都開著時，高台之間似乎才走得通。",glow:"next"},
        {at:135,text:"看好了，下一步按這裡。",glow:"next",demo:"next"}]}),entry:"to-reply4"},
    "reply-6":{name:"墨水庫",width:1170,safe:true,noReset:true,bg:"r-bg-gate",ledge:"stone",gaps:[],hints:[],
      entry:"to-reply7", /* v93 沒帶入口時站在石門內側、缺口下方的地面（原本是靠那扇門決定） */
      foes:["grimoire","gargoyle"],
      /* v92 往第 7 房的門在左邊高台上（單跳上不去）；石門往右移到高台外側，伏擊清掉以前照樣走不到左邊 */
      platforms:[{x1:140,x2:340,top:275},{x1:760,x2:920,top:GROUND_Y-110}],
      solve:"reply-ambush",
      /* v93 二段跳踩上落台以後，才伸出通往天花板缺口的石台。
         v95：飛頁長廊的裂牆破了以後多一階，不會二段跳也上得去 */
      steps:[{x1:160,x2:320,top:165,when:room=>room.routeDone("reply-boots")||room.opened("reply-wall")},
        {x1:380,x2:540,top:370,when:"reply-wall"}],
      abilityPickup:{key:"airJump",x:660,ready:room=>room.opened("reply-ambush"),
        riseText:"墨水庫中間的石座升起來了！",hint:"石座的紋樣暗著。跳起來以後再跳一次，踩上左邊的高台。"},
      abilityRoute:{id:"reply-boots",key:"airJump",kind:"doubleJump",fromX:340,toX:140,top:275,markX:240,safeBefore:470,safeAfter:180,refill:false,
        reason:"上面的缺口，要二段跳踩上左邊的高台才會伸出石台。",where:"石座在房間中間，打退怪物就升起來。",doneText:"踩上落台了！往上的石台伸出來了。"},
      goal:textTable(
        [(w,room)=>!zoneWorld("pro-05").solved.includes("reply-ambush"),"目標：打退墨水庫的怪物"],
        "目標：打退怪物後前往左邊"),
      doneGoal:textTable(
        [(w,room)=>room.routeDone("reply-boots")||room.opened("reply-wall"),"目標：踩著石台跳進上面的缺口"],
        [(w,room)=>abilityUsable("airJump"),"目標：二段跳上左邊的高台"],
        "目標：到石座拿月影之靴"),
      intro:textTable(
        [(w,room)=>room.done("reply-ambush"),"左邊高台上方有一個缺口。"],
        "空氣裡都是濃墨味，小心周圍動靜！"),
      doneText:"伏擊清空了！左邊的石門開了，裡面高台上方有缺口。",
      things:[
        {type:"reply-decor",id:"decor",x:585},
        {type:"reply-ambush",id:"ambush",x:620,flag:"reply-ambush",triggerX:620,mobs:[[520,"grimoire"],[780,"gargoyle"]]},
        {type:"reply-crack",id:"crack",x:86},
        {type:"reply-door",id:"exit",x:390,flag:"reply-ambush"}
      ]},
    "reply-7":replyGateRoom(7,"r-bg-gate",1624,{
      entry:"to-reply6", /* v93 沒帶入口時站在缺口右邊 */
      goal:textTable(
        [()=>replyBypass(7),"目標：裂牆一破石頭都鬆開了，往右走"],
        "目標：抵達右邊的出口閘門"),
      intro:textTable(
        [()=>replyBypass(7),"飛頁長廊的牆一破，這裡的石頭和閘門也鬆開了。想解題也可以。"],
        "上下兩層交錯著不同的石頭，頂上還有機關。"),
      doneText:"出口開了！往右進失控長廊。",
      doneGoal:"目標：往右進失控長廊",
      hints:[
        {at:45,text:"下層和上層各自需要留意不同刻紋的石頭。"},
        {at:90,text:"上方的踏板壓下去時，右邊的橋似乎會有反應。",glow:"next"},
        {at:135,text:"看好了，下一步按這裡。",glow:"next",demo:"next"}]},[]),
    "reply-8":{...replyGateRoom(8,"r-bg-long",1644,{
      goal:"目標：走到長廊盡頭，別留下開著的門",
      intro:"長廊上有好幾道門與移台。左上角可隨時開關追逐。",
      doneText:"長廊盡頭的門開了！守衛房在裡面，門後面的地板口掉回兩扇月門。",
      hints:[
        {at:45,text:"留意橫樑燈亮起的先後，後面關門的順序會用到。"},
        {at:90,text:"移台會接起地面缺口；若關錯，發亮的那一道還開著。",glow:"next"},
        {at:135,text:"看好了，下一步按這裡。",glow:"next",demo:"next"}]},
      [{type:"door",id:"to-guard",x:1590,to:"reply-9",at:"back",need:"reply-8",label:"守衛房"}]),
      width:2040,padL:180,entry:"to-reply7",alias:{"to-r3":"to-reply7"}}, /* v95 出口門後面多一段地板口；房尾多留一截，手機的跳、攻擊鍵才不會蓋住缺口 */
    "reply-9":{name:"守衛房",width:1170,arena:true,bg:"r-bg-front",ledge:"stone",gaps:[],
      platforms:[{x1:230,x2:390,top:GROUND_Y-140},{x1:780,x2:940,top:GROUND_Y-140}],
      questData:replyGuardData,make:scene=>new GuardRoom(scene,replyGuardData(),"reply-9"),
      things:[{type:"door",id:"back",x:90}]},
    "reply-10":{name:"石縫密室",width:1170,safe:true,bg:"r-bg-gate",ledge:"stone",gaps:[],hints:[],
      platforms:[{x1:460,x2:710,top:GROUND_Y-115}],
      goal:"目標：探索石縫密室",intro:"穿過石縫進到密室了，看看裡面藏了什麼。",
      things:[
        {type:"reply-chest",id:"reply-c2",x:585,base:GROUND_Y-115},
        {type:"reply-chest",id:"reply-c3",x:860}
      ]}
  });

  const edge=(id,dir,to,at,extra)=>({id,dir,to,at,...extra});
  const grid=(x,y,w=1)=>({x,y,w,h:1});
  const cell=(name,g,extra)=>({name,grid:g,bg:"r-bg-gate",ledge:"stone",built:!!ZONES.rooms[extra?.key],width:ZONES.rooms[extra?.key]?.width,...extra});
  const rooms={
    "reply-1":["抄寫前廳",grid(0,-2),{bg:"r-bg-front"}],
    "reply-2":["一開一關",grid(1,-2)],
    "reply-3":["忘了關",grid(2,-2)],
    "reply-4":["門中門",grid(2,-3)],
    "reply-5":["兩扇月門",grid(1,-3)],
    "reply-6":["墨水庫",grid(0,-3)],
    "reply-7":["雙層交錯",grid(0,-4)],
    "reply-8":["失控長廊",grid(1,-4,2),{bg:"r-bg-long"}],
    "reply-9":["守衛房",grid(2,-5),{kind:"guard",bg:"r-bg-front",bossId:"pro-05"}],
    "reply-10":["石縫密室",grid(-1,-3),{kind:"secret",ability:"mist"}]
  };
  Castle.registerZone("pro-05",{
    name:"回信室",prefix:"回信室",chapter:"pro",stageId:"pro-05",gateKey:"回信室",legacyDefaultOpen:true,built:true,
    start:"reply-1",fallback:"trunk-upper",bgm:"reply",
    chests:["reply-c1","reply-c2","reply-c3"],
    shorts:["trunk"],
    solved:["reply-2","reply-3","reply-4","reply-5","reply-ambush","reply-7","reply-8","reply-short"],
    textures:REPLY_TEX,
    rooms:Object.fromEntries(Object.entries(rooms).map(([key,[name,g,extra]])=>[key,cell(name,g,{...extra,key})])),
    openings:{
      "reply-1":[edge("to-trunk","down","trunk-upper","to-reply1",{pass:"hole",x:310,land:[450,GROUND_Y]}),
        edge("to-reply2","right","reply-2","to-reply1")],
      "reply-2":[edge("to-reply1","left","reply-1","to-reply2"),edge("to-reply3","right","reply-3","to-reply2",{need:"reply-2"})],
      "reply-3":[edge("to-reply2","left","reply-2","to-reply3"),edge("to-reply4","up","reply-4","to-reply3",{pass:"hole",x:830,land:[880,GROUND_Y],need:"reply-3",needMsg:"右邊的閘門還沒升起，天花板的鐵柵打不開。"})],
      "reply-4":[edge("to-reply3","down","reply-3","to-reply4",{pass:"hole",x:915,w:120,land:[780,GROUND_Y]}),edge("to-reply5","left","reply-5","to-reply4",{need:"reply-4",toX:420})],
      "reply-5":[edge("to-reply4","right","reply-4","to-reply5",{x:420,need:"reply-3",needMsg:"門中門要先從「忘了關」走過一次。"}),edge("to-reply6","left","reply-6","to-reply5",{need:"reply-5"}),
        edge("short-reply","up","reply-8","short-reply",{pass:"hole",x:1200,w:120,land:[1200,GROUND_Y],arriveOnly:true,needMsg:"這個缺口只能從上面下來，跳不回去。"})],
      "reply-6":[edge("to-reply5","right","reply-5","to-reply6"),edge("to-reply7","up","reply-7","to-reply6",{pass:"hole",x:240,land:[460,GROUND_Y],need:"reply-ambush",needRoute:w=>w.solved.includes("reply-wall")?"":"reply-boots"}),
        edge("to-secret","left","reply-10","to-reply6",{ability:"mist"})],
      "reply-7":[edge("to-reply6","down","reply-6","to-reply7",{pass:"hole",x:50,w:100,land:[280,GROUND_Y]}),edge("to-reply8","right","reply-8","to-reply7",{
        ready:()=>["reply-7","reply-wall"].some(replySaved)||!!Castle.zone("pro-05")?.free?.(),needMsg:"出口還鎖著，先把這間的機關解開。"})],
      "reply-8":[edge("to-reply7","left","reply-7","to-reply8"),edge("to-guard","up","reply-9","to-reply8",{kind:"door",need:"reply-8"}),
        edge("short-reply","down","reply-5","short-reply",{pass:"hole",x:1800,w:130,land:[1700,GROUND_Y],need:"reply-8",needMsg:"出口還鎖著，先把長廊收好。",oneWay:true,short:"trunk",setFlag:"reply-short"})],
      "reply-9":[edge("to-reply8","down","reply-8","to-guard",{kind:"door"})],
      "reply-10":[edge("to-reply6","right","reply-6","to-secret",{toX:170})] /* 落在石縫這一側：能力被放回也走得回去 */
    },
    extra:{
      free:()=>Array.isArray(S.lit)&&S.lit.includes("pro-05"),
      enter(){
        const z=Castle.zone("pro-05"),fromTrunk=Castle.world().zone===CASTLE.trunkZone,
          here=[Castle.world().room,zoneWorld("pro-05").here].find(k=>z.rooms[k]?.built);
        const key=questState("pro-05").pass&&!S.lit.includes("pro-05")?"reply-9":fromTrunk?z.start:here||z.start;
        Zones.enter(key,key==="reply-9"?"back":fromTrunk?"to-trunk":key==="reply-8"?"to-reply7":"");
      }
    }
  });
}
