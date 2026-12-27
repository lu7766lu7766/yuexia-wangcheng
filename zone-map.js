"use strict";
/* v86 地圖室：礦車、道岔、轉盤。盤面與規則在 puzzle-rails.js，這裡只有畫面、房間資料與分區註冊。
   框架在 zone-puzzle.js（解謎房）與 zone-guard.js（守衛房）。
   目前先做第 2 房（名冊閣）、第 8 房（補橋總站）與第 9 房（守衛房），其餘房間先佔格（built:false）。 */
const MAP_ART="assets/hd86/";
const MAP_TEX={
  "m-bg-map-room":MAP_ART+"bg-map-room.webp",
  "m-bg-mine":MAP_ART+"bg-mine.webp",
  "m-bg-station":MAP_ART+"bg-station.webp",
  "m-door":"assets/hd82/door-stone.webp",
  ...Object.fromEntries([
    "bridge-0","bridge-1","bridge-2","bridge-3",
    "cart","cart-stone","cart-front",
    "crest-1","crest-2","crest-3","crest-4","crest-fake",
    "lever","rail","rail-dead","rail-bridge","recall-bell",
    "roster","roster-old",
    "sign","sign-old","sign-new","sign-fake",
    "stone-block","switch-left","switch-right","turntable","turntable-arrow"
  ].map(n=>["m-"+n,MAP_ART+n+".webp"]))
};
/* 遊戲內預設顯示寬高（對應 sizes.json，不寫死於貼圖像素） */
const MAP_SIZE={
  turntable:[86,86],"turntable-arrow":[54,26],
  "switch-left":[54,68],"switch-right":[54,68],
  lever:[58,76],"recall-bell":[48,88],
  cart:[74,56],"cart-stone":[74,56],"cart-front":[74,32],
  rail:[64,18],"rail-dead":[64,18],"rail-bridge":[64,28],
  sign:[128,48],"sign-old":[128,48],"sign-new":[128,48],"sign-fake":[128,48],
  crest:[28,28],"stone-block":[36,30],bridge:[340,56]
};
/* 四條線索：玩機關時記下，守衛戰結算再列一次 */
const MAP_NOTES=[
  "名冊：用名字查出門牌號碼，要看最新的",
  "驛馬路標：只認門牌號碼",
  "地址寫法：城 → 房間 → 要找什麼",
  "冒牌招牌：從右往左，對完整的名字"
];
function mapNote(i){const t="地圖室・"+MAP_NOTES[i];if(!S.clues.includes(t)){S.clues.push(t);save();renderClues()}}

const MAP_COLOR_HEX={ivory:0xeee8d5,amber:0xf0aa42,silver:0x7bb8f2,slate:0x6e7888,scenic:0x6be0a6};
const MAP_COLOR_CSS={ivory:"#eee8d5",amber:"#f0aa42",silver:"#7bb8f2",slate:"#8c96a6"};
const MAP_CREST_KEY={tower:"m-crest-1",crow:"m-crest-2",lion:"m-crest-3",moon:"m-crest-4",fake:"m-crest-fake"};
const MAP_LAUNCH_ACTS=new Set(["launch","launch1","launch2","launchW","launchE"]);

/* ===== 邏輯轉接層：讓 PuzzleRails 對齊 zone-puzzle.js 契約，不改 puzzle-rails.js 規則 ===== */
const MapRailsAdapter={
  start(board,flags){
    return PuzzleRails.start(board,{setIndex:Number.isInteger(flags?.setIndex)?flags.setIndex:0});
  },
  actions:state=>PuzzleRails.actions(state),
  apply(state,action){
    const next=PuzzleRails.apply(state,action);
    if(MAP_LAUNCH_ACTS.has(action)){
      const r=PuzzleRails.run(state);
      next.lastRun={...r,action,seq:(state.lastRun?.seq||0)+1};
    }
    return next;
  },
  run:state=>state.lastRun||PuzzleRails.run(state),
  solved:state=>PuzzleRails.solved(state),
  save:state=>PuzzleRails.save(state),
  load(board,record,flags){
    if(!record||typeof record!=="object"||!Object.keys(record).length)return this.start(board,flags);
    return PuzzleRails.load(record,board);
  }
};

/* 抽一次題組並立即存入本房盤面，讀檔／換房／重生都不會重抽 */
function mapRoomFlags(board){
  return ()=>{
    const key="map-"+board,w=zoneWorld("pro-03"),rec=w.puzzle?.[key];
    if(rec&&Number.isInteger(rec.n)&&rec.n>=0&&rec.n<PuzzleRails.NUMBER_SETS.length)return {setIndex:rec.n};
    const setIndex=Math.floor(Math.random()*PuzzleRails.NUMBER_SETS.length);
    w.puzzle={...w.puzzle,[key]:PuzzleRails.save(PuzzleRails.start(board,{setIndex}))};
    save();
    return {setIndex};
  };
}

/* ===== 盤面顯示座標與雙段折線路由（所有岔口 ≥20°、0 交叉、站牌不重疊、避開手機按鍵與小地圖） ===== */
const MAP_LAYOUTS={
  /* 第 2 房：名冊閣（1170 寬一畫面看完，站牌只寫門牌號碼） */
  2:{
    width:1170,signW:126,signH:48,recallX:238,cargo:"cart",
    nodes:{
      start:[335,268],s1:[495,268],s2:[665,316],
      sA:[845,178],sC:[845,264],sB:[845,352]
    },
    controls:{
      recall:{x:238,label:"回車鈴"},
      launch:{x:335,label:"發車"},
      "flip:s1":{x:495,label:"道岔一"},
      "flip:s2":{x:665,label:"道岔二"}
    },
    /* 空物件代表直連；有陣列則為中間折點 */
    bends:{},
    order:()=>"白塔城"
  },
  /* 第 8 房：補橋總站（1840 寬讓右側站牌在電腦與手機都不壓到小地圖；五岔口離開角差全 ≥20.5°、0 交叉、寬站牌容納 9 字） */
  8:{
    width:1840,signW:196,signH:44,recallX:235,cargo:"cart-stone",
    nodes:{
      start:[325,268],tt:[450,268],
      swA1:[595,178],swC1:[705,368],swB1:[835,274],swA2:[995,196],
      "fake-same-1":[845,132],
      "true-white":[1505,136],"fake-tail-1":[1505,198],
      "fake-same-2":[1215,256],"true-lion":[1505,298],
      "fake-tail-2":[1215,344],"true-moon":[1505,382]
    },
    controls:{
      recall:{x:235,label:"回車鈴"},
      launch:{x:325,label:"發車"},
      "turn:tt":{x:450,label:"轉盤"},
      "flip:swA1":{x:595,label:"王都一"},
      "flip:swC1":{x:705,label:"北嶺"},
      "flip:swB1":{x:835,label:"南境"},
      "flip:swA2":{x:995,label:"王都二"}
    },
    bends:{
      "swA1->fake-same-1":[[690,132]],
      "swA1->swA2":[[690,196]],
      "swA2->true-white":[[1140,136]],
      "swA2->fake-tail-1":[[1140,198]],
      "swB1->fake-same-2":[[920,256]],
      "swB1->true-lion":[[920,298]],
      "swC1->fake-tail-2":[[790,344]],
      "swC1->true-moon":[[790,382]]
    },
    bridge:{x:1350,y:472,w:340,h:56},
    order:st=>PuzzleRails.R8_ORDERS[Math.min(st.bridge||0,PuzzleRails.R8_ORDERS.length-1)]
  }
};

/* ===== 名冊右上彈窗（開啟時暫停提示計時） ===== */
const MapRosterUI=(()=>{
  let btn=null,overlay=null,activeRoom=null,timerPause=0,keyFn=null;
  function ensureDom(){
    if(btn&&overlay)return;
    const style=document.createElement("style");
    style.id="mapRosterStyle";
    style.textContent=`
      #mapRosterBtn{position:fixed;left:12px;top:72px;z-index:26;display:inline-flex;align-items:center;gap:6px;
        padding:6px 12px;border-radius:999px;border:1.5px solid #e6c46e;background:rgba(14,18,38,.9);
        color:#ffe9a8;font:700 13px/1 system-ui,"Noto Sans TC",sans-serif;cursor:pointer;box-shadow:0 4px 12px rgba(0,0,0,.45)}
      #mapRosterBtn[hidden]{display:none}
      #mapRosterBtn:active{transform:scale(.96)}
      #mapRosterBtn img{width:22px;height:16px;object-fit:contain}
      #mapRosterModal{position:fixed;inset:0;z-index:60;display:flex;align-items:center;justify-content:center;
        background:rgba(4,6,18,.68);padding:12px}
      #mapRosterModal[hidden]{display:none}
      .mr-card{position:relative;width:min(540px,94vw);max-height:88vh;overflow:auto;
        background:linear-gradient(180deg,#261e1a,#18141c);border:2px solid #d4b05e;border-radius:14px;
        padding:16px 18px;color:#fff4db;font-family:system-ui,"Noto Sans TC",sans-serif;box-shadow:0 12px 32px rgba(0,0,0,.65)}
      .mr-head{display:flex;align-items:center;justify-content:space-between;gap:10px;border-bottom:1px solid rgba(212,176,94,.35);padding-bottom:8px;margin-bottom:10px}
      .mr-head h3{margin:0;font-size:18px;color:#ffe694}
      .mr-close{border:1px solid #d4b05e;background:#2f2420;color:#ffe9a8;border-radius:8px;padding:4px 12px;font:700 14px system-ui;cursor:pointer}
      .mr-order{background:rgba(255,214,102,.12);border:1px solid rgba(255,214,102,.45);border-radius:10px;padding:8px 12px;margin-bottom:10px;font-size:14px}
      .mr-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:8px}
      .mr-row{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 10px;border-radius:8px;background:rgba(255,244,219,.08);border:1px solid rgba(212,176,94,.28);font-size:14px}
      .mr-row b{color:#ffd86e;font-size:15px}
      .mr-meta{display:flex;align-items:center;gap:8px}
      .mr-crest{width:28px;height:28px;object-fit:contain}
      .mr-swatch{display:inline-block;width:14px;height:14px;border-radius:4px;border:1px solid rgba(255,255,255,.5);vertical-align:middle;margin-right:4px}
      .mr-note{margin:10px 0 0;font-size:13px;color:#d6ccb5;line-height:1.45}
      @media(max-height:420px){#mapRosterBtn{top:58px;left:10px;padding:5px 10px;font-size:12px}}
    `;
    document.head.appendChild(style);
    btn=document.createElement("button");
    btn.id="mapRosterBtn";btn.type="button";btn.setAttribute("aria-label","翻開名冊");
    btn.innerHTML=`<img src="${MAP_ART}roster.webp" alt=""><span>名冊</span>`;
    btn.onclick=()=>toggle();
    document.body.appendChild(btn);
    overlay=document.createElement("div");
    overlay.id="mapRosterModal";overlay.hidden=true;overlay.setAttribute("role","dialog");overlay.setAttribute("aria-modal","true");
    overlay.onclick=e=>{if(e.target===overlay)close()};
    document.body.appendChild(overlay);
    keyFn=e=>{if(e.key==="Escape"&&overlay&&!overlay.hidden)close()};
    window.addEventListener("keydown",keyFn);
  }
  function render(){
    if(!activeRoom||!overlay)return;
    const {board,state}=activeRoom;
    const rv=PuzzleRails.rosterView(state);
    if(board===2){
      const rows=Object.entries(rv.entries).map(([city,info])=>`<div class="mr-row"><span>${htmlText(city)}</span><b>${info.no} 號</b></div>`).join("");
      overlay.innerHTML=`<div class="mr-card"><div class="mr-head"><h3>城名名冊（${htmlText(rv.label)}）</h3><button type="button" class="mr-close">關閉</button></div>
        <div class="mr-order">本次委託：把貨物送到 <b>白塔城</b></div>
        <div class="mr-grid">${rows}</div>
        <p class="mr-note">站牌只有號碼，先在這裡查好號碼，再撥動道岔把礦車送過去。</p></div>`;
    }else{
      const ord=PuzzleRails.R8_ORDERS[Math.min(state.bridge||0,PuzzleRails.R8_ORDERS.length-1)];
      const rows=PuzzleRails.R8_ORDERS.map(o=>{
        const m=PuzzleRails.CITY_META[o.city];
        const crest=`${MAP_ART}${(MAP_CREST_KEY[m.badge]||"m-crest-1").slice(2)}.webp`;
        return `<div class="mr-row"><span class="mr-meta"><img class="mr-crest" src="${crest}" alt=""><span><b>${htmlText(m.fullName)}</b><br><small><span class="mr-swatch" style="background:${MAP_COLOR_CSS[m.trackColor]}"></span>${htmlText(m.trackLabel)}・${htmlText(m.badgeLabel)}</small></span></span></div>`;
      }).join("");
      const doneTxt=state.bridge>=3?"全部三段石料都送到了，斷橋已補好！":`第 ${(state.bridge||0)+1} 趟委託：送石料到 <b>${htmlText(ord.city)}．${htmlText(ord.region)}</b>`;
      overlay.innerHTML=`<div class="mr-card"><div class="mr-head"><h3>補橋總站名冊（斷橋 ${state.bridge||0}/3）</h3><button type="button" class="mr-close">關閉</button></div>
        <div class="mr-order">${doneTxt}</div>
        <div class="mr-grid">${rows}</div>
        <p class="mr-note">冒牌站混在其中！對三件事：① 徽章 ② 軌道顏色 ③ 招牌<b>從右往左</b>核對完整城名。</p></div>`;
    }
    overlay.querySelector(".mr-close").onclick=()=>close();
  }
  function open(){
    if(!activeRoom)return;
    ensureDom();
    activeRoom.state=activeRoom.room.puzzle?.host?.state||activeRoom.state;
    timerPause=activeRoom.room.idle||0;
    activeRoom.room.idlePaused=true;
    render();
    overlay.hidden=false;
    mapNote(0);
  }
  function close(){
    if(!overlay||overlay.hidden)return;
    overlay.hidden=true;
    if(activeRoom?.room){activeRoom.room.idlePaused=false;activeRoom.room.idle=timerPause}
  }
  function toggle(){if(overlay&&!overlay.hidden)close();else open()}
  function attach(room,board,state){
    ensureDom();
    activeRoom={room,board,state};
    btn.hidden=false;
    overlay.hidden=true;
    room.s.events.once("shutdown",()=>detach(room));
  }
  function detach(room){
    if(activeRoom&&room&&activeRoom.room!==room)return;
    if(overlay)overlay.hidden=true;
    if(btn)btn.hidden=true;
    activeRoom=null;
  }
  function updateState(state){
    if(activeRoom){activeRoom.state=state;if(overlay&&!overlay.hidden)render()}
  }
  return {open,close,attach,detach,updateState,isOpen:()=>!!(overlay&&!overlay.hidden)};
})();

/* ===== 軌道與機關畫面 ===== */
function mapRailView(room,state,d){
  const s=room.s,board=d.board,graph=PuzzleRails.ROOM_GRAPHS[board],layout=MAP_LAYOUTS[board],B=GROUND_Y+4,calm=()=>s.fxReduced;
  const emap=Object.fromEntries(graph.edges.map(e=>[e.id,e]));
  const isStation=id=>graph.nodes[id]?.kind==="station";
  const pt=id=>layout.nodes[id];
  const img=(key,x,y,w,h,depth)=>{
    const im=s.add.image(x,y,s.textures.exists(key)?key:zoneStandIn(s,32,32)).setDepth(depth);
    if(w&&h)im.setDisplaySize(w,h);
    return im;
  };
  const stand=(key,x,w,h,depth,base=B)=>img(key,x,base,w,h,depth).setOrigin(.5,1);
  const shade=(x,w)=>s.add.ellipse(x,B+1,w,11,0x000000,.42).setDepth(3);

  /* 每條軌段的折線（站牌進入左緣，不壓進文字框） */
  function edgePts(edge){
    const a=pt(edge.from),b=pt(edge.to),mids=layout.bends[edge.id]||[];
    const end=isStation(edge.to)?[b[0]-layout.signW/2+4,b[1]]:b;
    return [a,...mids,end];
  }
  /* 兩點之間的軌道貼圖段 */
  function drawRailSeg(x1,y1,x2,y2,depth,thick=16){
    const len=Math.hypot(x2-x1,y2-y1);if(len<2)return null;
    const ang=Math.atan2(y2-y1,x2-x1)*180/Math.PI;
    const mx=(x1+x2)/2,my=(y1+y2)/2;
    const src=s.textures.exists("m-rail")&&s.textures.get("m-rail").getSourceImage();
    const seg=src
      ?s.add.tileSprite(mx,my,len,thick,"m-rail").setTileScale(thick/src.height)
      :s.add.rectangle(mx,my,len,thick*.6,0x5e6a7c);
    return seg.setDepth(depth).setAngle(ang);
  }
  /* 畫所有軌段：底軌＋彩色側邊識別條＋通電亮光＋接點鉚釘 */
  const edgeDraw={};
  for(const e of graph.edges){
    const pts=edgePts(e),parts=[],trims=[],glowPts=[];
    const trackHex=e.trackColor?MAP_COLOR_HEX[e.trackColor]:null;
    const trimG=trackHex?s.add.graphics().setDepth(3.55):null;
    const glowG=s.add.graphics().setDepth(3.75).setBlendMode(Phaser.BlendModes.ADD);
    for(let i=1;i<pts.length;i++){
      const [x1,y1]=pts[i-1],[x2,y2]=pts[i];
      const seg=drawRailSeg(x1,y1,x2,y2,3.4,18);if(seg)parts.push(seg);
      if(trimG){
        trimG.lineStyle(4,trackHex,.92).lineBetween(x1,y1-7,x2,y2-7);
        trimG.lineStyle(4,trackHex,.92).lineBetween(x1,y1+7,x2,y2+7);
        trims.push(trimG);
      }
      glowPts.push({x:x1,y:y1},{x:x2,y:y2});
      if(i<pts.length-1){
        /* 折彎處補一顆銅鉚釘蓋住接縫，看起來像平順接軌 */
        s.add.circle(x2,y2,7.5,0x6e5b3f).setStrokeStyle(2,0x2a2117).setDepth(3.65);
      }
    }
    const gColor=trackHex||0xffe066;
    glowG.lineStyle(11,gColor,.32).strokePoints(glowPts);
    glowG.lineStyle(3,0xfff2b2,.9).strokePoints(glowPts);
    edgeDraw[e.id]={e,pts,parts,trimG,glowG};
  }
  function updateLit(st){
    const lit=new Set(PuzzleRails.litSegments(st).segments);
    for(const [id,obj] of Object.entries(edgeDraw)){
      const on=lit.has(id);
      for(const p of obj.parts){
        p.setAlpha(on?1:.88);
        if(p.type!=="Rectangle"){if(on)p.clearTint();else p.setTint(0xa0aebf)}
      }
      if(obj.trimG)obj.trimG.setAlpha(on?1:.78);
      obj.glowG.setVisible(on);
    }
  }

  /* 節點：發車台、轉盤、道岔標誌、站牌 */
  const ttArrows={},swMarkers={},signObjs={};
  const edgeDirAngle=(nodeId,edgeId)=>{
    const pts=edgePts(emap[edgeId]);
    return Math.atan2(pts[1][1]-pts[0][1],pts[1][0]-pts[0][0])*180/Math.PI;
  };
  const activeEdgeOf=(n,st)=>{
    if(n.kind==="switch")return n.out[st[n.mech]?1:0];
    if(n.kind==="turntable")return n.out[st[n.mech]%n.out.length];
    return null;
  };
  const connectRod=(x,topY)=>{
    const g=s.add.graphics().setDepth(3.1);
    g.lineStyle(2,0xc8a452,.42);
    for(let y=topY+24;y<B-72;y+=14)g.lineBetween(x,y,x,Math.min(y+7,B-72));
  };

  for(const n of Object.values(graph.nodes)){
    const [x,y]=pt(n.id);
    if(n.kind==="dock"){
      s.add.rectangle(x,y,18,22,0x3c3450).setStrokeStyle(2,0xc8a452).setDepth(3.9);
      connectRod(x,y);
    }else if(n.kind==="turntable"){
      img("m-turntable",x,y,...MAP_SIZE.turntable,4.1);
      const arr=img("m-turntable-arrow",x,y,...MAP_SIZE["turntable-arrow"],4.3);
      arr.setOrigin(.32,.5);
      arr.setAngle(edgeDirAngle(n.id,activeEdgeOf(n,state)));
      ttArrows[n.id]={n,arr};
      connectRod(x,y+24);
    }else if(n.kind==="switch"){
      s.add.circle(x,y,17,0x1d253d,.95).setStrokeStyle(2.5,0x6bd5f7).setDepth(4.1);
      const arr=img("m-turntable-arrow",x,y,38,18,4.3).setOrigin(.28,.5);
      arr.setAngle(edgeDirAngle(n.id,activeEdgeOf(n,state)));
      swMarkers[n.id]={n,arr};
      connectRod(x,y);
    }else if(n.kind==="station"){
      const sw=layout.signW,sh=layout.signH;
      const bg=img("m-sign",x,y,sw,sh,4.2);
      const ns=PuzzleRails.NUMBER_SETS[state.setIndex||0];
      let text="",fontSize=15,color="#fff4d6",crest=null;
      if(board===2){
        /* 第 2 房：站牌只寫號碼，名字要去名冊查 */
        text=`${ns.cities[n.city]} 號`;
        fontSize=19;
      }else{
        /* 第 8 房：完整城名（最長 9 字，容納在 196 寬牌內）＋徽章＋軌道色標 */
        text=n.label;
        fontSize=13;
        color="#fff6e0";
        const ck=MAP_CREST_KEY[n.badge]||"m-crest-1";
        crest=img(ck,x-sw/2+2,y-sh/2+2,26,26,4.5);
        /* 右下角小色條方便色覺辨識 */
        const barColor=MAP_COLOR_HEX[n.trackColor]||0x8c96a6;
        s.add.rectangle(x,y+sh/2-5,sw-44,3,barColor,.9).setDepth(4.35);
      }
      const label=s.add.text(board===8?x+8:x,y,text,{
        fontFamily:FLOAT_FONT,fontSize:fontSize+"px",fontStyle:"bold",color,stroke:"#120a1c",strokeThickness:3.5
      }).setOrigin(.5).setDepth(4.4);
      if(board===8&&label.width>sw-38)label.setScale((sw-38)/label.width,1);
      signObjs[n.id]={n,bg,label,crest};
    }
  }

  /* 地面控制把手（發車桿、回車鈴、道岔把手、轉盤旋柄），全都在受控物正下方 */
  const handles={};
  for(const [action,cfg] of Object.entries(layout.controls)){
    const x=cfg.x;
    if(action==="recall"){
      shade(x,52);stand("m-recall-bell",x,...MAP_SIZE["recall-bell"],6.3);
      room.plate(x,GROUND_Y+14,cfg.label);
      handles[action]={x};
    }else if(action==="launch"){
      shade(x,64);const im=stand("m-lever",x,...MAP_SIZE.lever,6.3);
      room.plate(x,GROUND_Y+14,cfg.label);
      handles[action]={x,im};
    }else if(action.startsWith("flip:")){
      const id=action.slice(5),n=graph.nodes[id],ang=edgeDirAngle(id,activeEdgeOf(n,state));
      shade(x,58);
      /* 往右分岔一律用向右指牌，並依實際分岔方向微傾上／下，避免左右符號與軌道相反 */
      const im=stand("m-switch-right",x,...MAP_SIZE["switch-right"],6.3).setAngle(Phaser.Math.Clamp(ang*.4,-12,12));
      const chevron=img("m-turntable-arrow",x,B-86,36,16,6.4).setOrigin(.3,.5).setAngle(ang);
      room.plate(x,GROUND_Y+14,cfg.label);
      handles[action]={x,im,chevron,n};
    }else if(action.startsWith("turn:")){
      const id=action.slice(5),n=graph.nodes[id];
      shade(x,66);
      const wheel=img("m-turntable",x,B-40,56,56,6.3);
      const chevron=img("m-turntable-arrow",x,B-40,42,20,6.4).setOrigin(.3,.5).setAngle(edgeDirAngle(id,activeEdgeOf(n,state)));
      room.plate(x,GROUND_Y+14,cfg.label);
      handles[action]={x,wheel,chevron,n};
    }
  }

  /* 第 8 房：斷橋進度實景（補橋 0→1→2→3） */
  let bridgeIm=null,bridgeText=null;
  if(layout.bridge){
    const {x,y,w,h}=layout.bridge;
    bridgeIm=stand("m-bridge-"+Math.min(3,state.bridge||0),x,w,h,3.8,y);
    bridgeText=s.add.text(x,y-h+4,`斷橋 ${state.bridge||0}/3`,{
      fontFamily:FLOAT_FONT,fontSize:"14px",fontStyle:"bold",color:"#ffe694",stroke:"#0b0d1d",strokeThickness:4,
      backgroundColor:"rgba(10,12,28,.75)",padding:{x:5,y:1}
    }).setOrigin(.5,1).setDepth(4.5);
  }
  const setBridgeLook=lv=>{
    if(!bridgeIm)return;
    const n=Math.min(3,lv|0),k="m-bridge-"+n;
    if(s.textures.exists(k))bridgeIm.setTexture(k).setDisplaySize(layout.bridge.w,layout.bridge.h);
    bridgeText?.setText(n>=3?"斷橋已補好 3/3":`斷橋 ${n}/3`);
  };

  /* 礦車（空車或載石車；預留 cart-front 前蓋供第 7 房載人疊層） */
  const cartTex="m-"+layout.cargo;
  const [cw,ch]=MAP_SIZE[layout.cargo];
  const cart=img(cartTex,...pt("start"),cw,ch,7.4);
  const cartFront=null; /* 第 7 房載人時改用 cart + hero + cart-front 疊層 */
  let stopTag=null;
  const clearStopTag=()=>{if(stopTag){for(const o of stopTag){s.tweens.killTweensOf(o);o.destroy()}stopTag=null}};
  const showStopTag=(x,y,text,bad)=>{
    clearStopTag();
    const ring=s.add.graphics().setDepth(4.6);
    ring.lineStyle(4,bad?0xff6b6b:0x7ef0a6,.95).strokeRoundedRect(x-layout.signW/2-4,y-layout.signH/2-4,layout.signW+8,layout.signH+8,10);
    const lbl=s.add.text(x,y-layout.signH/2-18,text,{
      fontFamily:FLOAT_FONT,fontSize:"14px",fontStyle:"bold",color:bad?"#ffb3b3":"#b9ffd0",stroke:"#120a1c",strokeThickness:4,
      backgroundColor:"rgba(10,12,28,.85)",padding:{x:6,y:2}
    }).setOrigin(.5,1).setDepth(8.8);
    if(!calm())s.tweens.add({targets:ring,alpha:.35,duration:420,yoyo:true,repeat:-1});
    stopTag=[ring,lbl];
  };
  const placeCartAtNode=nid=>{
    const p=pt(nid);if(!p)return;
    const x=isStation(nid)?p[0]-layout.signW/2-34:p[0];
    cart.setPosition(x,p[1]).setAngle(0);
    if(cartFront)cartFront.setPosition(x,p[1]).setAngle(0);
  };
  /* 讀檔重進：礦車停在它原本的位置 */
  if(state.cart&&state.cart!=="start"&&pt(state.cart))placeCartAtNode(state.cart);
  updateLit(state);

  /* 把 run.segments 展開成整條折線，車沿線走 */
  function pathPolyline(run){
    const pts=[];let len=0;
    const add=p=>{const q=pts[pts.length-1];if(q){const d0=Math.hypot(p[0]-q[0],p[1]-q[1]);if(d0<1)return;len+=d0}pts.push(p)};
    for(const eid of run.segments||[]){
      const e=emap[eid];if(!e)continue;
      for(const p of edgePts(e))add(p);
    }
    if(!pts.length)add(pt("start"));
    return {pts,len};
  }
  const sample=(pts,dist)=>{
    for(let i=1;i<pts.length;i++){
      const x1=pts[i-1][0],y1=pts[i-1][1],x2=pts[i][0],y2=pts[i][1];
      const step=Math.hypot(x2-x1,y2-y1);
      if(dist<=step||i===pts.length-1){
        const k=step?Math.min(1,dist/step):1;
        const ang=Phaser.Math.Clamp(Math.atan2(y2-y1,x2-x1)*180/Math.PI,-26,26);
        return [Phaser.Math.Linear(x1,x2,k),Phaser.Math.Linear(y1,y2,k),ang];
      }
      dist-=step;
    }
    return [pts[0][0],pts[0][1],0];
  };

  let runningCart=false,fakeMobSpawned=false;
  function play(run){
    clearStopTag();
    const {pts,len}=pathPolyline(run);
    const travel=Math.min(2200,Math.max(650,run.durationMs||900));
    runningCart=true;
    const [sx,sy]=pts[0];cart.setPosition(sx,sy).setAngle(0);
    zoneSfx("cart-roll");s.fxDust(sx,sy+14,.6,.5);
    /* 拉桿往前推 */
    if(handles.launch?.im)s.tweens.add({targets:handles.launch.im,angle:{from:0,to:24},duration:160,yoyo:true});
    s.tweens.addCounter({from:0,to:len,duration:travel,ease:"Sine.InOut",onUpdate:tw=>{
      const [cx,cy,ang]=sample(pts,tw.getValue());
      cart.setPosition(cx,cy).setAngle(ang);
      if(cartFront)cartFront.setPosition(cx,cy).setAngle(ang);
    },onComplete:()=>{
      zoneSfx("cart-stop");s.fxDust(cart.x,cart.y+12,.75,.5);
    }});
    return travel+120;
  }

  function done(run,after){
    runningCart=false;
    s.cameras.main.startFollow(s.hero,false,.08,.08);
    MapRosterUI.updateState(after);
    const endId=run.stop&&pt(run.stop)?run.stop:null;
    const ep=endId?pt(endId):[cart.x,cart.y];
    if(run.outcome==="ok"){
      s.fxSpark(ep[0],ep[1],1.3,0x80f0a6);
      if(board===2){
        mapNote(0);mapNote(1);
        showStopTag(ep[0],ep[1],`送達 ${run.stationNo} 號！`,false);
      }else if(board===8){
        mapNote(2);mapNote(3);
        const lv=after.bridge||0;
        /* 石塊飛往斷橋補上一段 */
        if(layout.bridge){
          const blk=img("m-stone-block",ep[0],ep[1],...MAP_SIZE["stone-block"],8.9);
          s.tweens.add({targets:blk,x:layout.bridge.x,y:layout.bridge.y-28,duration:520,ease:"Quad.In",onComplete:()=>{
            blk.destroy();setBridgeLook(lv);zoneSfx("bridge-piece");s.fxShake(240,.0035);s.fxDust(layout.bridge.x,layout.bridge.y-12,1.2,.7);
          }});
        }
        placeCartAtNode("start");
        room.say0(lv>=3?"最後一車石料送到了！斷橋全部補好，左邊的門開了！":`石料送達真站！斷橋補好第 ${lv}/3 段，請看名冊送下一趟。`);
        updateLit(after);
      }
      return;
    }
    if(run.outcome==="fake"){
      mapNote(3);
      if(endId&&signObjs[endId]&&s.textures.exists("m-sign-fake")){
        signObjs[endId].bg.setTexture("m-sign-fake").setDisplaySize(layout.signW,layout.signH);
      }
      showStopTag(ep[0],ep[1],"冒牌站！",true);
      s.fxSmoke(ep[0],ep[1],1.2);
      const mobX=Math.min(layout.width-120,Math.max(380,s.hero.x+210));
      const kind=(after.fakeHits||0)%2?"grimoire":"skeleton";
      s.spawnMobs([[mobX,kind]]);
      fakeMobSpawned=true;
      room.say0(`冒牌站「${run.station?.label||""}」！徽章、軌色與招牌從右往左都對不上，跳出小怪了！打完搖回車鈴退回。`);
      return;
    }
    showStopTag(ep[0],ep[1],run.stationNo?`錯站：${run.stationNo} 號`:"停在錯站",true);
    s.fxSmoke(ep[0],ep[1],.9);
    room.say0(run.message||"走錯站了，搖回車鈴把車退回發車台。");
  }

  /* 掛上右上角名冊按鈕（同場景切房 dispose 時也清掉） */
  MapRosterUI.attach(room,board,state);
  if(typeof room.dispose==="function"){const prevDispose=room.dispose.bind(room);room.dispose=opts=>{MapRosterUI.detach(room);return prevDispose(opts)}}

  return {
    control(action,thing){
      const x=thing.x;
      const why=fn=>st=>PuzzleRails.solved(st)?"這一間已經送達了。":fn(st);
      if(action==="recall")return {glowAt:[x,B-68],why:why(()=>"礦車就在發車台，不用搖鈴。")};
      if(action==="launch")return {glowAt:[x,B-60],why:why(()=>"礦車還停在站裡，先搖回車鈴退回。")};
      if(action.startsWith("flip:"))return {glowAt:[x,B-64],why:why(()=>"先搖回車鈴，再撥道岔。")};
      return {glowAt:[x,B-50],why:why(()=>"先搖回車鈴，再轉轉盤。")};
    },
    change(action,before,after){
      MapRosterUI.updateState(after);
      if(action.startsWith("flip:")){
        const id=action.slice(5),h=handles[action],n=graph.nodes[id],mk=swMarkers[id];
        zoneSfx("switch-throw");
        const targetAng=edgeDirAngle(id,activeEdgeOf(n,after));
        if(h?.im){s.tweens.killTweensOf(h.im);s.tweens.add({targets:h.im,angle:Phaser.Math.Clamp(targetAng*.4,-12,12),duration:180,ease:"Back.Out"})}
        for(const o of [mk?.arr,h?.chevron])if(o){s.tweens.killTweensOf(o);s.tweens.add({targets:o,angle:targetAng,duration:180,ease:"Back.Out"})}
        updateLit(after);
      }else if(action.startsWith("turn:")){
        const id=action.slice(5),n=graph.nodes[id],tt=ttArrows[id],h=handles[action];
        zoneSfx("turntable");
        const targetAng=edgeDirAngle(id,activeEdgeOf(n,after));
        if(tt?.arr){s.tweens.killTweensOf(tt.arr);s.tweens.add({targets:tt.arr,angle:targetAng,duration:260,ease:"Back.Out"})}
        if(h?.chevron){s.tweens.killTweensOf(h.chevron);s.tweens.add({targets:h.chevron,angle:targetAng,duration:260,ease:"Back.Out"})}
        if(h?.wheel)s.tweens.add({targets:h.wheel,angle:h.wheel.angle+90,duration:260,ease:"Quad.Out"});
        updateLit(after);
      }else if(action==="recall"){
        clearStopTag();zoneSfx("recall-bell");s.fxRing(layout.recallX,B-64,0xffe27a,1);
        placeCartAtNode("start");updateLit(after);
        room.say0("礦車退回發車台了。");
      }
    },
    play,done,
    solved(){
      if(board===8)setBridgeLook(3);
      clearStopTag();
    },
    demo(action){
      const h=handles[action];if(!h)return;
      const g=s.add.graphics().setDepth(8.9);
      g.lineStyle(4,0xffe694,.95).strokeCircle(h.x,B-56,36);
      s.tweens.add({targets:g,alpha:0,scale:1.25,duration:520,repeat:2,onComplete:()=>g.destroy()});
    },
    update(time,dt,host){
      if(runningCart&&layout.width>1170){
        const cam=s.cameras.main,max=Math.max(0,s.worldW+s.padR-1170);
        cam.stopFollow();
        cam.scrollX+=(Phaser.Math.Clamp(cart.x-585,0,max)-cam.scrollX)*Math.min(1,dt/110);
      }
      if(fakeMobSpawned&&!FOES.off){
        const alive=s.mobs.getChildren().filter(m=>m.active&&!m.getData("dead")).length;
        if(alive===0){fakeMobSpawned=false;room.say0("小怪退散了！搖回車鈴把車退回發車台。")}
      }
      if(room.idlePaused)room.idle=0;
      const st=host.state;
      if(board===8&&bridgeText&&st.bridge!==undefined&&bridgeText.text!==(st.bridge>=3?"斷橋已補好 3/3":`斷橋 ${st.bridge}/3`))setBridgeLook(st.bridge);
    }
  };
}

/* ===== 專用零件：石門 & 第 8 房打完小怪才能搖鈴 ===== */
function mapDoorPart(room,d){
  const s=room.s,im=s.textures.exists("m-door")
    ?s.add.image(d.x,GROUND_Y+6,"m-door").setOrigin(.5,1).setDisplaySize(96,GROUND_Y+12)
    :s.add.rectangle(d.x,GROUND_Y+6,84,GROUND_Y+12,0x3b4060).setOrigin(.5,1);
  im.setDepth(6.5);
  if(room.opened(d.flag))im.setVisible(false);
  room.walls.push({x:d.x,half:40,solid:true,on:()=>!room.opened(d.flag)});
  return {solved:(flag,now)=>{
    if(flag!==d.flag||!im.visible)return;
    if(now){im.setVisible(false);return}
    zoneSfx("gate-open");s.fxShake(420,.004);
    s.tweens.add({targets:im,y:-12,duration:900,ease:"Quad.InOut",onComplete:()=>{im.setVisible(false);s.fxDust(d.x,GROUND_Y+2,1.5,.7)}});
  }};
}

function mapRecallPart(room,d){
  const board=room.puzzle,host=board.host,art=board.view.control("recall",d);
  const liveFoes=()=>FOES.off?0:room.s.mobs.getChildren().filter(m=>m.active&&!m.getData("dead")).length;
  return {
    r:d.r??56,glowAt:art.glowAt,
    mark:()=>liveFoes()>0?"shut":host.can("recall")?"new":"seen",
    use:()=>{
      if(liveFoes()>0){room.say0("先打倒冒牌站跳出來的小怪，再搖回車鈴。");return}
      if(!host.running&&!host.act("recall"))room.say0(art.why(host.state));
    },
    update:()=>art.update?.(host.state)
  };
}

/* ===== 房間建構 ===== */
function mapRailRoom(board,bg,doorX,text){
  const data=PuzzleRails.ROOM_DEFS[board],layout=MAP_LAYOUTS[board],key="map-"+board;
  const ctlType=id=>board===8&&id==="recall"?"map-recall":"ctl";
  const things=[
    {type:"puzzle",id:"next",logic:()=>MapRailsAdapter,board,flag:key,view:mapRailView,flags:mapRoomFlags(board)},
    ...Object.entries(layout.controls).map(([id,cfg])=>({type:ctlType(id),id,x:cfg.x,r:id==="recall"?48:54})),
    {type:"map-door",id:"exit",x:doorX,flag:key}
  ];
  return {name:data.name,width:layout.width,bg,ledge:"wood",gaps:[],platforms:[],solve:key,hintBy:"老製圖師",
    clueText:board===8?()=>"斷橋 "+(zoneWorld("pro-03").puzzle?.["map-8"]?.br||0)+"/3":undefined,
    doneGoal:board===8?"目標：往左進守衛房":"目標：往右進下一間",things,...text};
}

/* ===== 註冊地圖室分區 ===== */
if(typeof Castle!=="undefined"&&typeof PuzzleRails!=="undefined"&&typeof ZONES!=="undefined"&&typeof zoneControlPart==="function"&&typeof guardData==="function"){
  Castle.registerPart("map-door",mapDoorPart);
  Castle.registerPart("map-recall",mapRecallPart);
  Object.assign(ZONES.rooms,{
    "map-2":mapRailRoom(2,"m-bg-map-room",1136,{
      goal:"目標：查名冊，把貨送到白塔城",
      intro:"站牌只有號碼，先按左上「名冊」查好白塔城是幾號。",
      doneText:"白塔城收到貨了！右邊的門開了。",
      hints:[
        {at:40,text:"點左上角「名冊」，找出白塔城對應的號碼。"},
        {at:80,text:"撥動道岔，讓亮起來的軌道接到白塔城的號碼站。",glow:"next"},
        {at:120,text:"看好了，先按發亮的這一樣。",glow:"next",demo:"next"}]}),
    "map-8":mapRailRoom(8,"m-bg-station",44,{
      goal:()=>{const b=zoneWorld("pro-03").puzzle?.["map-8"]?.br||0;const o=PuzzleRails.R8_ORDERS[Math.min(b,2)];return b>=3?"目標：斷橋補好了，往左走":"目標：送石料補橋（"+b+"/3）下一站："+o.city},
      intro:"按左上「名冊」核對徽章、軌色與招牌（由右往左），送三趟石料補橋。",
      doneText:"斷橋補好了！左邊通往守衛房的門開了。",
      hints:[
        {at:45,text:"每趟要對三件事：徽章、軌道顏色、招牌由右往左的完整城名。"},
        {at:90,text:"亮起來的機關可以先動。",glow:"next"},
        {at:135,text:"看好了，下一步按這裡。",glow:"next",demo:"next"}]}),
    "map-9":{name:"守衛房",width:1170,arena:true,bg:"m-bg-map-room",ledge:"wood",gaps:[],
      platforms:[{x1:185,x2:345,top:GROUND_Y-115},{x1:825,x2:985,top:GROUND_Y-115}],
      questData:mapGuardData,make:scene=>new GuardRoom(scene,mapGuardData(),"map-9"),
      things:[{type:"door",id:"back",x:90}]}
  });

  const edge=(id,dir,to,at,extra)=>({id,dir,to,at,...extra});
  const grid=(x,y,w=1)=>({x,y,w,h:1});
  const cell=(name,g,extra)=>({name,grid:g,bg:"m-bg-map-room",ledge:"wood",built:!!ZONES.rooms[extra?.key],...extra});
  const rooms={
    "map-1":["製圖前廳",grid(3,0)],
    "map-2":["名冊閣",grid(4,0)],
    "map-3":["轉盤間",grid(5,0)],
    "map-4":["兩段路",grid(6,0)],
    "map-5":["換號",grid(7,0)],
    "map-6":["礦坑",grid(7,1),{bg:"m-bg-mine"}],
    "map-7":["自己上車",grid(6,1),{bg:"m-bg-mine"}],
    "map-8":["補橋總站",grid(4,1,2),{bg:"m-bg-station"}],
    "map-9":["守衛房",grid(3,1),{kind:"guard",bg:"m-bg-map-room",bossId:"pro-03"}],
    "map-10":["廢礦道",grid(8,1),{kind:"secret",bg:"m-bg-mine",ability:"wolf"}]
  };
  Castle.registerZone("pro-03",{
    name:"地圖室",prefix:"地圖室",chapter:"pro",stageId:"pro-03",gateKey:"地圖室",legacyDefaultOpen:true,built:true,
    start:"map-2",fallback:"trunk-hall",bgm:"search",
    chests:["map-c1","map-c2","map-c3"],
    shorts:["map-short"],
    solved:["map-2","map-3","map-4","map-5","map-ambush","map-7","map-8"],
    textures:MAP_TEX,
    rooms:Object.fromEntries(Object.entries(rooms).map(([key,[name,g,extra]])=>[key,cell(name,g,{...extra,key})])),
    openings:{
      "map-1":[edge("to-trunk","left","trunk-east","",{kind:"door",oneWay:true}),edge("to-map2","right","map-2","to-map1"),
        edge("to-guard","down","map-9","to-map1",{kind:"door",need:"map-8"})],
      "map-2":[edge("to-map1","left","map-1","to-map2"),edge("to-map3","right","map-3","to-map2",{need:"map-2"})],
      "map-3":[edge("to-map2","left","map-2","to-map3"),edge("to-map4","right","map-4","to-map3",{need:"map-3"})],
      "map-4":[edge("to-map3","left","map-3","to-map4"),edge("to-map5","right","map-5","to-map4",{need:"map-4"})],
      "map-5":[edge("to-map4","left","map-4","to-map5"),edge("to-map6","down","map-6","to-map5",{kind:"door",need:"map-5"})],
      "map-6":[edge("to-map5","up","map-5","to-map6",{kind:"door"}),edge("to-map7","left","map-7","to-map6",{need:"map-ambush"}),
        edge("to-secret","right","map-10","to-map6",{ability:"wolf"})],
      "map-7":[edge("to-map6","right","map-6","to-map7"),edge("to-map8","left","map-8","to-map7",{need:"map-7"})],
      "map-8":[edge("to-map7","right","map-7","to-map8"),edge("to-guard","left","map-9","to-map8",{need:"map-8"}),
        edge("short-map","up","trunk-hall","",{kind:"door",oneWay:true,short:"map-short"})],
      "map-9":[edge("to-map8","right","map-8","to-guard"),edge("to-map1","up","map-1","to-guard",{kind:"door"})],
      "map-10":[edge("to-map6","left","map-6","to-secret")]
    },
    extra:{
      /* 舊存檔已經點亮地圖室的：守衛房和所有門直接放行，機關照樣能玩 */
      free:()=>Array.isArray(S.lit)&&S.lit.includes("pro-03"),
      enter(){
        const z=Castle.zone("pro-03"),here=[Castle.world().room,zoneWorld("pro-03").here].find(k=>z.rooms[k]?.built);
        const key=questState("pro-03").pass&&!S.lit.includes("pro-03")?"map-9":here||z.start;
        Zones.enter(key,key==="map-9"?"back":"");
      }
    }
  });
}

/* 守衛沿用 v73 失序的地圖冊：題目、招式、數值全照 quest-rooms.js，只換場地與台詞 */
function mapGuardData(){
  return guardData("pro-03",{platforms:ZONES.rooms["map-9"].platforms,
    talk:{exit:"回地圖室",tipAsk:"走近失序的地圖冊，頭上出現符號就按上。",tipPass:"考驗已通過：走近地圖冊按上，直接開戰。",
      tipWon:"航線恢復了。想再挑戰，走近按上就行。",retry:"再想一想",goalAsk:"目標：接受地圖冊的考驗",goalFight:"目標：馴服失序的地圖冊"},
    guard:{bg:"m-bg-map-room",exit:["map-2",""],after:["回地圖室看看","map-2",""],notes:MAP_NOTES}});
}
