"use strict";
/* v86 地圖室：礦車、道岔、轉盤。盤面與規則在 puzzle-rails.js，這裡只有畫面、房間資料與分區註冊。
   框架在 zone-puzzle.js（解謎房）與 zone-guard.js（守衛房）。
   包含第 1～10 房（第 1 前廳、第 2 名冊閣、第 3 轉盤間、第 4 兩段路、第 5 換號、第 6 礦坑伏擊、
   第 7 自己上車、第 8 補橋總站、第 9 守衛房、第 10 廢礦道密室）。 */
const MAP_ART="assets/hd86/";
const MAP_TEX={
  "m-bg-map-room":MAP_ART+"bg-map-room.webp",
  "m-bg-mine":MAP_ART+"bg-mine.webp",
  "m-bg-station":MAP_ART+"bg-station.webp",
  "m-door":"assets/hd82/door-stone.webp",
  "m-npc":"assets/hd73/map-npc.webp",
  "m-chest-shut":"assets/hd83/chest-shut.webp",
  "m-chest-open":"assets/hd83/chest-open.webp",
  "m-crate":"assets/hd82/crate.webp",
  "m-candle":"assets/hd94/props/candelabra.webp",
  "m-crack-wall":MAP_ART+"crack-wall.webp",
  "m-crack-wall-broken":MAP_ART+"crack-wall-broken.webp",
  ...Object.fromEntries([
    "bridge-0","bridge-1","bridge-2","bridge-3",
    "cart","cart-stone","cart-front",
    "chasm-deep","chasm-left","chasm-right",
    "crest-1","crest-2","crest-3","crest-4","crest-fake","crest-tower",
    "lever","rail","rail-dead","rail-bridge",
    "roster","roster-old",
    "sign","sign-old","sign-new","sign-fake",
    "stone-block","switch-left","switch-right","turntable","turntable-arrow"
  ].map(n=>["m-"+n,MAP_ART+n+".webp"]))
};
/* 遊戲內預設顯示寬高（對應 sizes.json，不寫死於貼圖像素） */
const MAP_SIZE={
  turntable:[84,84],"turntable-arrow":[52,24],
  "switch-left":[54,68],"switch-right":[54,68],
  lever:[58,76],
  cart:[74,56],"cart-stone":[74,56],"cart-front":[74,32],
  rail:[64,18],"rail-dead":[64,18],"rail-bridge":[64,28],
  sign:[128,48],"sign-old":[128,48],"sign-new":[128,48],"sign-fake":[128,48],
  crest:[28,28],"stone-block":[36,30],bridge:[310,54]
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
const MAP_LAUNCH_ACTS=new Set(["launch","launch1","launch2","launchW","launchE"]);

/* 白塔徽預留 m-crest-tower（待補 crest-tower.png），缺圖時退回 m-crest-1；真正的冒牌站顯示缺角徽章 m-crest-fake */
function mapCrestKey(s,badge,isFake){
  if(isFake)return "m-crest-fake";
  if(badge==="tower")return s?.textures?.exists?.("m-crest-tower")?"m-crest-tower":"m-crest-1";
  return ({crow:"m-crest-2",lion:"m-crest-3",moon:"m-crest-4",fake:"m-crest-fake"})[badge]||"m-crest-1";
}
function mapCrestUrl(s,badge,isFake){
  const key=mapCrestKey(s,badge,isFake);
  return MAP_ART+key.slice(2)+".webp";
}

/* 第 4 房中文鍵轉 ASCII 代號，避免被 castle.js 的 castleOkId 濾掉（不改 castle.js） */
const R4_CITY_TO_CODE={"金獅港":"G","黑鴉鎮":"C","白塔城":"W"};
const R4_CODE_TO_CITY={G:"金獅港",C:"黑鴉鎮",W:"白塔城"};
const R4_ROOM_TO_CODE={"藏書閣":"lib","鐘樓":"bell"};
const R4_CODE_TO_ROOM={lib:"藏書閣",bell:"鐘樓"};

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
    }else if(state.lastRun){
      /* 保留同一物件參照：避免 deepClone 後被 zone-puzzle 誤判成新的動畫而跳過 change() */
      next.lastRun=state.lastRun;
    }else{
      delete next.lastRun;
    }
    return next;
  },
  run:state=>state.lastRun||PuzzleRails.run(state),
  solved:state=>PuzzleRails.solved(state),
  save(state){
    const rec=PuzzleRails.save(state);
    if(rec.r===4){
      if(rec.ac&&R4_CITY_TO_CODE[rec.ac])rec.ac=R4_CITY_TO_CODE[rec.ac];else delete rec.ac;
      if(rec.ar&&R4_ROOM_TO_CODE[rec.ar])rec.ar=R4_ROOM_TO_CODE[rec.ar];else delete rec.ar;
    }
    return rec;
  },
  load(board,record,flags){
    if(!record||typeof record!=="object"||!Object.keys(record).length)return this.start(board,flags);
    const copy={...record};
    if((copy.r===4||board===4)){
      copy.ac=copy.ac&&R4_CODE_TO_CITY[copy.ac]?R4_CODE_TO_CITY[copy.ac]:(copy.ac||"");
      copy.ar=copy.ar&&R4_CODE_TO_ROOM[copy.ar]?R4_CODE_TO_ROOM[copy.ar]:(copy.ar||"");
    }
    return PuzzleRails.load(copy,board);
  }
};

/* 抽一次題組並立即存入本房盤面，讀檔／換房／重生都不會重抽 */
function mapRoomFlags(board){
  return ()=>{
    const key="map-"+board,w=zoneWorld("pro-03"),rec=w.puzzle?.[key];
    if(rec&&Number.isInteger(rec.n)&&rec.n>=0&&rec.n<PuzzleRails.NUMBER_SETS.length)return {setIndex:rec.n};
    const setIndex=Math.floor(Math.random()*PuzzleRails.NUMBER_SETS.length);
    w.puzzle={...w.puzzle,[key]:MapRailsAdapter.save(MapRailsAdapter.start(board,{setIndex}))};
    save();
    return {setIndex};
  };
}

/* ===== 各房盤面座標（保留上方 y<95 空白、左右按鍵區淨空、岔口 ≥20°、0 交叉） ===== */
const MAP_LAYOUTS={
  /* 第 2 房：名冊閣（1170 寬一畫面看完，站牌只寫號碼） */
  2:{
    width:1170,signW:126,signH:48,cargo:"cart",
    nodes:{
      start:[335,256],s1:[495,256],s2:[665,302],
      sA:[845,168],sC:[845,252],sB:[845,338]
    },
    controls:{
      launch:{x:335,label:"發車"},
      "flip:s1":{x:495,label:"道岔一"},
      "flip:s2":{x:665,label:"道岔二"}
    },
    bends:{}
  },
  /* 第 3 房：轉盤間（1170 寬，發車台從前方下方明確進站軌進入四向轉盤） */
  3:{
    width:1170,signW:126,signH:46,cargo:"cart",
    nodes:{
      start:[415,342],tt:[600,236],
      sN:[600,130],sE:[835,236],sS:[600,342],sW:[365,236]
    },
    controls:{
      launch:{x:415,label:"發車"},
      "turn:tt":{x:600,label:"轉盤"}
    },
    bends:{
      "start->tt":[[415,294],[535,294]]
    }
  },
  /* 第 4 房：兩段路（1740 寬，選城轉盤 → 三城中轉 → 各城獨立道岔選房；右移避開右上縮圖） */
  4:{
    width:1740,signW:128,signH:44,cargo:"cart",
    nodes:{
      start:[315,236],ttCity:[435,236],
      hubG:[625,148],hubC:[625,236],hubW:[625,326],
      swG:[840,148],swC:[840,236],swW:[840,326],
      rG0:[1245,122],rG1:[1495,152],
      rC0:[1245,210],rC1:[1495,244],
      rW0:[1245,298],rW1:[1495,334]
    },
    controls:{
      launch1:{x:335,label:"出發"},
      "turn:ttCity":{x:450,label:"選城"},
      launch2:{x:625,label:"進房"},
      "flip:swG":{x:775,label:"金獅岔"},
      "flip:swC":{x:895,label:"黑鴉岔"},
      "flip:swW":{x:1015,label:"白塔岔"}
    },
    bends:{
      "swG->rG0":[[905,122]],"swG->rG1":[[905,152]],
      "swC->rC0":[[905,210]],"swC->rC1":[[905,244]],
      "swW->rW0":[[905,298]],"swW->rW1":[[905,334]]
    }
  },
  /* 第 5 房：換號（1860 寬，綠線觀光短程右移避開左上名冊鈕；兩條貨運支線才亮燈） */
  5:{
    width:1860,signW:144,signH:44,cargo:"cart",
    nodes:{
      start:[315,238],tt:[445,238],
      new_sign:[860,134],obs:[1105,134],
      swA:[825,228],swB:[695,332],
      sOld:[1205,246],sNew:[1465,168],
      sTwin:[1205,302],sLion:[1465,346]
    },
    controls:{
      launch:{x:335,label:"發車"},
      "turn:tt":{x:460,label:"轉盤"},
      "flip:swB":{x:695,label:"支線乙"},
      "flip:swA":{x:825,label:"支線甲"}
    },
    bends:{
      "swA->sNew":[[905,188],[1295,168]],
      "swA->sOld":[[905,246]],
      "swB->sTwin":[[795,302]],
      "swB->sLion":[[795,346]]
    }
  },
  /* 第 7 房：自己上車（1740 寬，左右對齊大地圖：右岸進場＝邏輯 west、左岸對岸＝邏輯 east） */
  7:{
    width:1740,signW:120,signH:42,cargo:"cart",ride:true,
    nodes:{
      west:[1435,244],ttW:[1320,244],
      westDead:[1320,136],westLoop:[1320,336],
      swW:[1155,244],westSpur:[1055,136],
      chasm:[870,244],
      swE:[585,244],eastLatch:[670,336],
      ttE:[420,244],eastDead:[420,136],eastLoop:[420,336],
      east:[290,244]
    },
    controls:{
      launchW:{x:1375,label:"東發車"},
      "turn:ttW":{x:1265,label:"東轉盤"},
      "flip:swW":{x:1155,label:"東道岔"},
      "pull:latchE":{x:680,label:"開回程鎖"},
      "flip:swE":{x:460,label:"西道岔"},
      "turn:ttE":{x:350,label:"西轉盤"},
      launchE:{x:240,label:"西發車"}
    },
    bends:{},
    chasm:{from:745,to:995}
  },
  /* 第 8 房：補橋總站（2110 寬，左右對齊大地圖：右側進場發車、左側斷橋與守衛房；五岔口 ≥21°、0 交叉、把手相距 ≥110） */
  8:{
    width:2110,signW:208,signH:44,cargo:"cart-stone",
    nodes:{
      start:[1805,240],tt:[1680,240],
      swA1:[1535,164],swC1:[1425,336],swB1:[1295,236],swA2:[1055,176],
      "fake-same-1":[1185,126],
      "true-white":[610,126],"fake-tail-1":[610,178],
      "fake-same-2":[885,222],"true-lion":[610,262],
      "fake-tail-2":[885,302],"true-moon":[610,340]
    },
    controls:{
      launch:{x:1745,label:"發車"},
      "turn:tt":{x:1635,label:"轉盤"},
      "flip:swA1":{x:1525,label:"王都一"},
      "flip:swC1":{x:1415,label:"北嶺"},
      "flip:swB1":{x:1295,label:"南境"},
      "flip:swA2":{x:1055,label:"王都二"}
    },
    bends:{
      "swA1->fake-same-1":[[1435,126]],
      "swA1->swA2":[[1435,176]],
      "swA2->true-white":[[925,126]],
      "swA2->fake-tail-1":[[925,178]],
      "swB1->fake-same-2":[[1210,222]],
      "swB1->true-lion":[[1210,262]],
      "swC1->fake-tail-2":[[1340,302]],
      "swC1->true-moon":[[1340,340]]
    },
    bridge:{x:235,y:GROUND_Y+18,w:320,h:68,from:90,to:380,wallX:392}
  }
};

/* ===== 名冊右上彈窗（開啟時暫停遊戲與提示計時；Esc 只關名冊不開選單；每列畫出徽章與軌色樣） ===== */
const MapRosterUI=(()=>{
  let btn=null,overlay=null,activeRoom=null,timerPause=0,keyFn=null,didPause=false,openedOnce=false;
  function ensureDom(){
    if(btn&&overlay)return;
    const style=document.createElement("style");
    style.id="mapRosterStyle";
    style.textContent=`
      #mapRosterBtn{position:fixed;left:calc(112px + env(safe-area-inset-left));top:68px;z-index:9;display:inline-flex;align-items:center;gap:5px;
        min-height:0;min-width:0;margin:0;height:30px;padding:4px 11px;border-radius:999px;border:1.5px solid #e6c46e;background:rgba(14,18,38,.92);
        color:#ffe9a8;font:700 13px/1 system-ui,"Noto Sans TC",sans-serif;cursor:pointer;box-shadow:0 4px 12px rgba(0,0,0,.45)}
      #mapRosterBtn::before{content:"";position:absolute;inset:-8px -10px;background:transparent}
      #mapRosterBtn[hidden]{display:none}
      #mapRosterBtn.mr-pulse{border-color:#fff2a8;animation:mrPulse 1.3s ease-in-out infinite}
      @keyframes mrPulse{0%,100%{box-shadow:0 4px 12px rgba(0,0,0,.45),0 0 0 0 rgba(255,220,104,.72)}50%{box-shadow:0 4px 14px rgba(0,0,0,.5),0 0 0 7px rgba(255,220,104,0),0 0 14px rgba(255,220,104,.95)}}
      @media(prefers-reduced-motion:reduce){#mapRosterBtn.mr-pulse{animation:none;box-shadow:0 4px 12px rgba(0,0,0,.45),0 0 0 3px rgba(255,220,104,.85)}}
      #scr-game.hidden #mapRosterBtn,#scr-game.quest-talk #mapRosterBtn,#scr-game.layout-edit #mapRosterBtn,body.layout-editing #mapRosterBtn,
      body:has(#introLayer:not(.hidden),#helpPanel:not(.hidden),#settingsPanel:not(.hidden),#pausePanel:not(.hidden),#teacherPanel:not(.hidden),#slotPanel:not(.hidden),#roomPanel:not(.hidden),#jobPanel:not(.hidden),#bossMissingPanel:not(.hidden),#proofPanel:not(.hidden),#echoPanel:not(.hidden)) #mapRosterBtn{display:none!important}
      #mapRosterBtn:active{transform:scale(.96)}
      #mapRosterBtn img{width:22px;height:16px;object-fit:contain}
      #mapRosterModal{position:fixed;inset:0;z-index:60;display:flex;align-items:center;justify-content:center;
        background:rgba(4,6,18,.68);padding:12px}
      #mapRosterModal[hidden]{display:none}
      .mr-card{position:relative;display:flex;flex-direction:column;width:min(560px,94vw);max-height:88dvh;overflow:hidden;
        background:linear-gradient(180deg,#261e1a,#18141c);border:2px solid #d4b05e;border-radius:14px;
        padding:12px 16px;color:#fff4db;font-family:system-ui,"Noto Sans TC",sans-serif;box-shadow:0 12px 32px rgba(0,0,0,.65)}
      .mr-head{flex:0 0 auto;display:flex;align-items:center;justify-content:space-between;gap:10px;border-bottom:1px solid rgba(212,176,94,.35);padding-bottom:7px;margin-bottom:8px}
      .mr-body{flex:1 1 auto;min-height:0;overflow:auto;-webkit-overflow-scrolling:touch;touch-action:pan-y;overscroll-behavior:contain;padding-right:2px}
      .mr-head h3{margin:0;font-size:17px;color:#ffe694}
      .mr-close{border:1px solid #d4b05e;background:#2f2420;color:#ffe9a8;border-radius:8px;padding:4px 12px;font:700 14px system-ui;cursor:pointer}
      .mr-order{background:rgba(255,214,102,.12);border:1px solid rgba(255,214,102,.45);border-radius:10px;padding:6px 10px;margin-bottom:8px;font-size:13.5px}
      .mr-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:6px}
      .mr-row{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:6px 10px;border-radius:8px;background:rgba(255,244,219,.08);border:1px solid rgba(212,176,94,.28);font-size:14px}
      .mr-row.is-old{background:rgba(120,62,48,.22);border-color:rgba(255,140,120,.45)}
      .mr-row b{color:#ffd86e;font-size:15px}
      .mr-meta{display:flex;align-items:center;gap:8px}
      .mr-crest{width:28px;height:28px;object-fit:contain;flex:0 0 28px}
      .mr-swatch{display:inline-block;width:16px;height:12px;border-radius:3px;border:1px solid rgba(255,255,255,.55);vertical-align:middle;margin-right:5px}
      .mr-old-no{text-decoration:line-through;color:#e09a9a;margin-right:6px;font-size:13px}
      .mr-what{margin:0 0 8px;padding:6px 10px;border-radius:8px;background:rgba(120,160,255,.12);border:1px solid rgba(160,196,255,.32);font-size:13px;color:#e6eeff;line-height:1.4}
      .mr-note{margin:8px 0 0;font-size:12.5px;color:#d6ccb5;line-height:1.4}
      .mr-sub{display:flex;flex-wrap:wrap;gap:6px 12px;margin-top:6px;font-size:13px;color:#ffe694}
      @media(max-height:420px){
        #mapRosterBtn{top:auto;bottom:calc(3px + min(env(safe-area-inset-bottom,0px),4px));left:calc(50% - min(env(safe-area-inset-bottom,0px)*8,150px));transform:translateX(-50%);height:22px;min-height:0;min-width:0;margin:0;padding:0 12px;font-size:11px;border-radius:999px;line-height:1}
        #mapRosterBtn::before{top:-14px;bottom:-8px;left:-10px;right:-10px}
        #mapRosterBtn:active{transform:translateX(-50%) scale(.96)}
        #mapRosterBtn img{width:14px;height:11px}
        #mapRosterModal{padding:6px}
        .mr-card{max-height:94dvh;padding:8px 12px;border-radius:11px}
        .mr-head{padding-bottom:5px;margin-bottom:6px}
        .mr-head h3{font-size:15px}
        .mr-close{padding:3px 10px;font-size:12.5px}
        .mr-what{margin-bottom:5px;padding:4px 8px;font-size:12px;line-height:1.3}
        .mr-order{padding:4px 8px;margin-bottom:5px;font-size:12.5px}
        .mr-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:4px}
        .mr-row{padding:4px 8px;font-size:12.5px}
        .mr-row b{font-size:13px}
        .mr-crest{width:22px;height:22px;flex:0 0 22px}
        .mr-sub{margin-top:5px;font-size:12px}
        .mr-note{margin-top:5px;font-size:11.5px;line-height:1.3}
      }
    `;
    document.head.appendChild(style);
    btn=document.createElement("button");
    btn.id="mapRosterBtn";btn.type="button";btn.setAttribute("aria-label","翻開名冊");
    btn.innerHTML=`<img src="${MAP_ART}roster.webp" alt=""><span>名冊</span>`;
    btn.onclick=()=>toggle();
    (document.getElementById("scr-game")||document.body).appendChild(btn);
    overlay=document.createElement("div");
    overlay.id="mapRosterModal";overlay.hidden=true;overlay.setAttribute("role","dialog");overlay.setAttribute("aria-modal","true");
    overlay.onclick=e=>{if(e.target===overlay)close()};
    document.body.appendChild(overlay);
    keyFn=e=>{if(e.key==="Escape"&&overlay&&!overlay.hidden){e.preventDefault();e.stopImmediatePropagation();close()}};
    window.addEventListener("keydown",keyFn,true);
  }
  function cityRowHtml(scene,city,info){
    const meta=PuzzleRails.CITY_META[city];
    const crest=meta?`<img class="mr-crest" src="${mapCrestUrl(scene,meta.badge,false)}" alt="">`:"";
    const swatch=meta?`<span class="mr-swatch" style="background:${MAP_COLOR_CSS[meta.trackColor]}" title="${htmlText(meta.trackLabel)}"></span>`:"";
    const noHtml=info.crossedOut&&info.oldNo
      ?`<span class="mr-old-no">${info.oldNo} 號</span><b>${info.no} 號</b>`
      :`<b>${info.no} 號${info.stale?"（舊頁污漬）":""}</b>`;
    return `<div class="mr-row${info.stale?" is-old":""}"><span class="mr-meta">${crest}<span>${swatch}${htmlText(city)}</span></span><span>${noHtml}</span></div>`;
  }
  function render(){
    if(!activeRoom||!overlay)return;
    const {board,state,room}=activeRoom,scene=room.s;
    const rv=PuzzleRails.rosterView(state);
    if(board===2||board===3){
      const target=board===2?"白塔城":"金獅港";
      const rows=Object.entries(rv.entries).map(([city,info])=>cityRowHtml(scene,city,info)).join("");
      overlay.innerHTML=`<div class="mr-card"><div class="mr-head"><h3>城名名冊（${htmlText(rv.label)}）</h3><button type="button" class="mr-close">關閉</button></div>
        <div class="mr-body"><p class="mr-what">名冊是「城名 ↔ 站牌號碼」對照表：站牌只寫號碼，查好號碼再調軌道。</p>
        <div class="mr-order">本次委託：把貨物送到 <b>${target}</b></div>
        <div class="mr-grid">${rows}</div></div></div>`;
    }else if(board===4){
      const ord=PuzzleRails.R4_ORDERS[Math.min(state.orderIdx||0,PuzzleRails.R4_ORDERS.length-1)];
      const rows=PuzzleRails.R4_CITY_ORDER.map(c=>cityRowHtml(scene,c,rv.entries[c])).join("");
      const subs=Object.entries(rv.subCodes).map(([k,v])=>`<span>${htmlText(k)}＝<b>${v}</b></span>`).join("");
      const ordTxt=state.orderIdx>=2?"兩趟都送達了！":`第 ${(state.orderIdx||0)+1}/2 趟：送往 <b>${htmlText(ord.city)}</b> 的 <b>${htmlText(ord.room)}</b>`;
      overlay.innerHTML=`<div class="mr-card"><div class="mr-head"><h3>兩段路名冊（${htmlText(rv.label)}）</h3><button type="button" class="mr-close">關閉</button></div>
        <div class="mr-body"><p class="mr-what">名冊是「城名 ↔ 站牌號碼」對照表：先選城進中轉站，再撥道岔選房碼（站牌寫「城號-房碼」）。</p>
        <div class="mr-order">${ordTxt}</div>
        <div class="mr-sub">房間代碼：${subs}</div>
        <div class="mr-grid" style="margin-top:5px">${rows}</div></div></div>`;
    }else if(board===5){
      const target=state.step===0?"白塔城":"金獅港";
      const rows=["白塔城","白樺城","金獅港"].map(c=>cityRowHtml(scene,c,rv.entries[c])).join("");
      const badge=state.seenNewNo?"已看到新漆站牌，名冊已更新！":"舊頁有污漬！請先搭綠色觀光短程看新漆號碼。";
      overlay.innerHTML=`<div class="mr-card"><div class="mr-head"><h3>${state.seenNewNo?"更新後名冊":"泛黃舊名冊"}（${htmlText(rv.label)}）</h3><button type="button" class="mr-close">關閉</button></div>
        <div class="mr-body"><p class="mr-what">名冊是「城名 ↔ 站牌號碼」對照表：看到新漆號後舊號劃掉，貨運支線燈才會亮起。</p>
        <div class="mr-order">${badge}<br>目前委託（${(state.step||0)+1}/2）：<b>${target}</b></div>
        <div class="mr-grid">${rows}</div></div></div>`;
    }else{
      const ord=PuzzleRails.R8_ORDERS[Math.min(state.bridge||0,PuzzleRails.R8_ORDERS.length-1)];
      const rows=PuzzleRails.R8_ORDERS.map(o=>{
        const m=PuzzleRails.CITY_META[o.city];
        const crest=mapCrestUrl(scene,m.badge,false);
        return `<div class="mr-row"><span class="mr-meta"><img class="mr-crest" src="${crest}" alt=""><span><b>${htmlText(m.fullName)}</b><br><small><span class="mr-swatch" style="background:${MAP_COLOR_CSS[m.trackColor]}"></span>${htmlText(m.trackLabel)}・${htmlText(m.badgeLabel)}</small></span></span></div>`;
      }).join("");
      const fakeUrl=mapCrestUrl(scene,"fake",true);
      const doneTxt=state.bridge>=3?"全部三段石料都送到了，斷橋已補好！":`第 ${(state.bridge||0)+1}/3 趟委託：送石料到 <b>${htmlText(ord.city)}．${htmlText(ord.region)}</b>`;
      overlay.innerHTML=`<div class="mr-card"><div class="mr-head"><h3>補橋總站名冊（斷橋 ${state.bridge||0}/3）</h3><button type="button" class="mr-close">關閉</button></div>
        <div class="mr-body"><p class="mr-what">名冊是正式站台的對照表：核對完整站名、徽章與軌道顏色，別送到冒牌站。</p>
        <div class="mr-order">${doneTxt}</div>
        <div class="mr-grid">${rows}</div>
        <p class="mr-note"><img src="${fakeUrl}" alt="" style="width:18px;height:18px;vertical-align:middle;margin-right:4px">冒牌站使用缺角徽章、鉛灰軌，且招牌<b>從右往左</b>與正式城名不合。</p></div></div>`;
    }
    overlay.querySelector(".mr-close").onclick=()=>close();
  }
  function open(){
    if(!activeRoom||!overlay||!overlay.hidden)return;
    if(document.getElementById("scr-game")?.classList.contains("hidden"))return;
    if(typeof overlayOpen==="function"&&overlayOpen())return;
    if(typeof enteringExplore!=="undefined"&&enteringExplore)return;
    if(typeof battleScene!=="undefined"&&battleScene?.stale)return;
    ensureDom();
    openedOnce=true;
    if(btn)btn.classList.remove("mr-pulse");
    activeRoom.state=activeRoom.room.puzzle?.host?.state||activeRoom.state;
    timerPause=activeRoom.room.idle||0;
    activeRoom.room.idlePaused=true;
    activeRoom.room.halt?.();
    render();
    overlay.hidden=false;
    if(typeof pauseExplore==="function"&&typeof phaserGame!=="undefined"&&phaserGame?.scene.isActive("Explore")){didPause=true;pauseExplore()}
    mapNote(0);
  }
  function close(){
    if(!overlay||overlay.hidden)return;
    overlay.hidden=true;
    if(activeRoom?.room){activeRoom.room.idlePaused=false;activeRoom.room.idle=timerPause}
    if(didPause){didPause=false;if(typeof resumeExplore==="function")resumeExplore()}
  }
  function toggle(){if(overlay&&!overlay.hidden)close();else open()}
  function attach(room,board,state){
    ensureDom();
    activeRoom={room,board,state};
    btn.hidden=false;
    btn.classList.toggle("mr-pulse",board===2&&!openedOnce&&!PuzzleRails.solved(state));
    overlay.hidden=true;
    didPause=false;
    if(board===5){
      const img=btn.querySelector("img");
      if(img)img.src=MAP_ART+(state.seenNewNo?"roster.webp":"roster-old.webp");
    }
    room.s.events.once("shutdown",()=>detach(room));
  }
  function detach(room){
    if(activeRoom&&room&&activeRoom.room!==room)return;
    if(overlay)overlay.hidden=true;
    if(btn){btn.hidden=true;btn.classList.remove("mr-pulse")}
    if(didPause){didPause=false;if(typeof resumeExplore==="function")resumeExplore()}
    activeRoom=null;
  }
  function updateState(state){
    if(!activeRoom)return;
    activeRoom.state=state;
    if(activeRoom.board===5&&btn){
      const img=btn.querySelector("img");
      if(img)img.src=MAP_ART+(state.seenNewNo?"roster.webp":"roster-old.webp");
    }
    if(btn&&activeRoom.board===2&&PuzzleRails.solved(state))btn.classList.remove("mr-pulse");
    if(overlay&&!overlay.hidden)render();
  }
  return {open,close,attach,detach,updateState,isOpen:()=>!!(overlay&&!overlay.hidden),hasOpened:()=>openedOnce};
})();

/* 斷崖：藏掉 stonePit 內建的亮白條與平直斷面，用共用手繪 chasm-left／right／deep 齊平地板 */
function mapChasm(s,from,to){
  const gap=to-from,H=74;
  for(const o of s.children.list){
    const k=o.texture?.key||"";
    if(k==="stone-broken1"||k==="stone-broken-1"||k==="stone-pit-"+gap)o.setVisible(false);
  }
  if(s.textures.exists("m-chasm-deep")&&s.textures.exists("m-chasm-left")&&s.textures.exists("m-chasm-right")){
    s.add.image(from-16,GROUND_Y,"m-chasm-deep").setOrigin(0,0).setDisplaySize(gap+32,H).setDepth(6.12);
    s.add.image(from-84,GROUND_Y,"m-chasm-left").setOrigin(0,0).setDisplaySize(118,H).setTint(0xc0ccdf).setDepth(6.15);
    s.add.image(to+84,GROUND_Y,"m-chasm-right").setOrigin(1,0).setDisplaySize(118,H).setTint(0xc0ccdf).setDepth(6.15);
    return;
  }
  const key="m-cv-chasm-"+gap;
  if(!s.textures.exists(key)){
    const tex=s.textures.createCanvas(key,gap,H),ctx=tex.getContext();
    const bg=ctx.createLinearGradient(0,0,0,H);
    bg.addColorStop(0,"#1c243d");bg.addColorStop(.36,"#101528");bg.addColorStop(.78,"#070a15");bg.addColorStop(1,"#04060d");
    ctx.fillStyle=bg;ctx.fillRect(0,0,gap,H);
    tex.refresh();
  }
  s.add.image(from,GROUND_Y,key).setOrigin(0,0).setDepth(6.12);
}

/* ===== 軌道與機關畫面 ===== */
const mapHubOf=st=>st.atCity==="金獅港"?"hubG":st.atCity==="黑鴉鎮"?"hubC":"hubW";
/* 車現在停在哪個節點。第 4、8 房的盤面只記「中轉站／房間／冒牌站」，照目前的道岔重走一遍就知道是哪一站（車在外面時道岔撥不動） */
function mapCartSeat(board,st,graph){
  if(!st.cart||graph.nodes[st.cart])return {node:st.cart||"start"};
  if(st.cart==="hub")return {node:mapHubOf(st)};
  const from=board===4?"hub":"start",run=PuzzleRails.run({...st,cart:from,player:from});
  return {node:run.path?.at(-1)?.node||"start",edge:run.segments?.at(-1)};
}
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

  /* 第 7 房深谷斷崖：層次岩壁、漸暗深淵、谷霧（無白亮條） */
  if(layout.chasm){
    const {from,to}=layout.chasm,cx=(from+to)/2;
    mapChasm(s,from,to);
    s.add.text(cx,GROUND_Y-10,"深谷斷崖",{
      fontFamily:FLOAT_FONT,fontSize:"12px",fontStyle:"bold",color:"#9cb8e8",stroke:"#05060f",strokeThickness:3
    }).setOrigin(.5,1).setDepth(3.2);
  }
  const onStartShore=st=>["west","westDead","westLoop","westSpur"].includes(st.player);

  /* 每條軌段的折線（站牌進入左緣或對應邊，不壓進文字框） */
  function edgePts(edge){
    const a=pt(edge.from),b=pt(edge.to),mids=layout.bends[edge.id]||[];
    let end=b;
    if(isStation(edge.to)){
      const dx=b[0]-(mids.length?mids[mids.length-1][0]:a[0]);
      const dy=b[1]-(mids.length?mids[mids.length-1][1]:a[1]);
      if(Math.abs(dy)>Math.abs(dx)*1.3)end=[b[0],b[1]+(dy>0?-layout.signH/2+4:layout.signH/2-4)];
      else if(dx<0)end=[b[0]+layout.signW/2-4,b[1]];
      else end=[b[0]-layout.signW/2+4,b[1]];
    }
    return [a,...mids,end];
  }
  function drawRailSeg(x1,y1,x2,y2,depth,thick=18,texKey="m-rail"){
    const len=Math.hypot(x2-x1,y2-y1);if(len<2)return null;
    const ang=Math.atan2(y2-y1,x2-x1)*180/Math.PI;
    const mx=(x1+x2)/2,my=(y1+y2)/2;
    const useKey=s.textures.exists(texKey)?texKey:"m-rail";
    const src=s.textures.exists(useKey)&&s.textures.get(useKey).getSourceImage();
    const seg=src
      ?s.add.tileSprite(mx,my,len,thick,useKey).setTileScale(thick/src.height)
      :s.add.rectangle(mx,my,len,thick*.6,0x5e6a7c);
    return seg.setDepth(depth).setAngle(ang);
  }
  /* 畫所有軌段：底軌＋彩色側邊識別條＋通電亮光＋接點鉚釘 */
  const edgeDraw={};
  for(const e of graph.edges){
    const pts=edgePts(e),parts=[],glowPts=[];
    const trackHex=e.trackColor?MAP_COLOR_HEX[e.trackColor]:e.color?MAP_COLOR_HEX[e.color]:null;
    const trimG=trackHex?s.add.graphics().setDepth(3.55):null;
    const glowG=s.add.graphics().setDepth(3.75).setBlendMode(Phaser.BlendModes.ADD);
    const overChasm=board===7&&(e.id==="swW->chasm"||e.id==="swE->chasm");
    for(let i=1;i<pts.length;i++){
      const [x1,y1]=pts[i-1],[x2,y2]=pts[i];
      const seg=drawRailSeg(x1,y1,x2,y2,3.4,overChasm?24:18,overChasm?"m-rail-bridge":"m-rail");
      if(seg)parts.push(seg);
      if(trimG){
        trimG.lineStyle(4,trackHex,.92).lineBetween(x1,y1-8,x2,y2-8);
        trimG.lineStyle(4,trackHex,.92).lineBetween(x1,y1+8,x2,y2+8);
      }
      glowPts.push({x:x1,y:y1},{x:x2,y:y2});
      if(i<pts.length-1)s.add.circle(x2,y2,7.5,0x6e5b3f).setStrokeStyle(2,0x2a2117).setDepth(3.65);
    }
    const gColor=trackHex||0xffe066;
    glowG.lineStyle(11,gColor,.34).strokePoints(glowPts);
    glowG.lineStyle(3,0xfff2b2,.92).strokePoints(glowPts);
    if(e.isLoop){
      const mid=pts[pts.length-1];
      s.add.circle(mid[0]+22,mid[1],14,0x000000,0).setStrokeStyle(3,0xa78bfa,.8).setDepth(3.6);
    }
    edgeDraw[e.id]={e,pts,parts,trimG,glowG,lit:false};
  }

  /* 第 5 房貨運鎖燈（改用圖示燈號與鎖頭，不放懸浮長句） */
  let lockLamp5=null;
  if(board===5){
    const g=s.add.graphics({x:516,y:266}).setDepth(4.6);
    const drawLamp=on=>{
      g.clear();
      g.fillStyle(0x161b2e,.94).fillRoundedRect(-14,-16,28,32,7);
      g.lineStyle(2,on?0xffe066:0x8c96a8,.95).strokeRoundedRect(-14,-16,28,32,7);
      if(on){
        g.fillStyle(0x6be0a6,1).fillCircle(0,-2,7);
        g.lineStyle(2.5,0xfff3b0,1).lineBetween(-4,8,4,8);
      }else{
        g.lineStyle(2.5,0xb8c2d4,1).strokeCircle(0,-5,5);
        g.fillStyle(0x525d70,1).fillRoundedRect(-7,-2,14,11,2);
        g.fillStyle(0x2a3140,1).fillCircle(0,3,2);
      }
    };
    drawLamp(!!state.seenNewNo);
    lockLamp5={g,draw:drawLamp};
  }
  const returnLock7=board===7?s.add.text(995,212,"鎖",{
    fontFamily:FLOAT_FONT,fontSize:"13px",fontStyle:"bold",color:"#ff9c8a",stroke:"#1a070b",strokeThickness:4,
    backgroundColor:"rgba(30,10,16,.86)",padding:{x:4,y:1}
  }).setOrigin(.5).setDepth(4.6):null;

  function updateLit(st){
    const lit=new Set(PuzzleRails.litSegments(st).segments);
    for(const [id,obj] of Object.entries(edgeDraw)){
      const on=lit.has(id);
      obj.lit=on;
      const locked5=board===5&&obj.e.requiresRoster&&!st.seenNewNo;
      for(const p of obj.parts){
        /* 沒通電與上鎖軌道都維持清晰暗軌，不可隱形讓道岔懸空 */
        p.setAlpha(locked5?.78:on?1:.88);
        if(p.type!=="Rectangle"){if(on)p.clearTint();else p.setTint(locked5?0x7c8a9e:0xa0aebf)}
      }
      if(obj.trimG)obj.trimG.setAlpha(locked5?.65:on?1:.78);
      obj.glowG.setVisible(on);
    }
    if(lockLamp5)lockLamp5.draw(!!st.seenNewNo);
    if(returnLock7){returnLock7.setText(st.eastUnlocked?"開":"鎖");returnLock7.setColor(st.eastUnlocked?"#9ff0b8":"#ff9c8a")}
  }

  /* 節點：發車台、轉盤、中轉站、道岔標誌、站牌 */
  const ttArrows={},swMarkers={},signObjs={};
  const edgeDirAngle=(nodeId,edgeId)=>{
    const e=emap[edgeId];if(!e)return 0;
    const pts=edgePts(e);
    if(e.from===nodeId)return Math.atan2(pts[1][1]-pts[0][1],pts[1][0]-pts[0][0])*180/Math.PI;
    const n=pts.length;
    return Math.atan2(pts[n-2][1]-pts[n-1][1],pts[n-2][0]-pts[n-1][0])*180/Math.PI;
  };
  const activeEdgeOf=(n,st)=>{
    if(n.kind==="switch")return n.out[st[n.mech]?1:0];
    if(n.kind==="turntable")return n.out[st[n.mech]%n.out.length];
    return null;
  };
  const connectRod=(x,topY)=>{
    const g=s.add.graphics().setDepth(3.1);
    g.lineStyle(2,0xc8a452,.42);
    for(let y=topY+22;y<B-72;y+=14)g.lineBetween(x,y,x,Math.min(y+7,B-72));
  };

  for(const n of Object.values(graph.nodes)){
    const [x,y]=pt(n.id);
    if(n.kind==="dock"){
      s.add.rectangle(x,y,20,22,0x3c3450).setStrokeStyle(2,0xc8a452).setDepth(3.9);
      if(board===3)s.add.text(x,y+38,"進站軌",{fontFamily:FLOAT_FONT,fontSize:"12px",fontStyle:"bold",color:"#ffe694",stroke:"#0b0d1d",strokeThickness:3}).setOrigin(.5).setDepth(4.2);
      connectRod(x,y);
    }else if(n.kind==="hub"){
      const ns=PuzzleRails.NUMBER_SETS[state.setIndex||0];
      img("m-sign",x,y,74,32,4.1);
      s.add.text(x,y,`${ns.cities[n.city]}`,{fontFamily:FLOAT_FONT,fontSize:"14px",fontStyle:"bold",color:"#ffe694",stroke:"#120a1c",strokeThickness:3}).setOrigin(.5).setDepth(4.3);
    }else if(n.kind==="waypoint"&&board===5){
      const ns=PuzzleRails.NUMBER_SETS[state.setIndex||0];
      img("m-sign-new",x,y,134,42,4.2);
      s.add.text(x,y,`白塔新號 ${ns.newWhiteTower}`,{fontFamily:FLOAT_FONT,fontSize:"13px",fontStyle:"bold",color:"#d8ffe8",stroke:"#0d241a",strokeThickness:3}).setOrigin(.5).setDepth(4.4);
    }else if(n.kind==="turntable"){
      img("m-turntable",x,y,...MAP_SIZE.turntable,4.1);
      const arr=img("m-turntable-arrow",x,y,...MAP_SIZE["turntable-arrow"],4.3).setOrigin(.32,.5);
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
      const tex=board===5?(n.isOld?"m-sign-old":n.isNew||n.isScenic?"m-sign-new":"m-sign"):"m-sign";
      const bg=img(tex,x,y,sw,sh,4.2);
      const ns=PuzzleRails.NUMBER_SETS[state.setIndex||0];
      let text="",fontSize=15,color="#fff4d6",crest=null;
      if(board===2||board===3){
        text=`${ns.cities[n.city]} 號`;fontSize=19;
      }else if(board===4){
        text=`${ns.cities[n.city]}-${ns.subCodes[n.room]}`;fontSize=17;
        const m=PuzzleRails.CITY_META[n.city];
        if(m)crest=img(mapCrestKey(s,m.badge,false),x-sw/2+2,y-sh/2+2,24,24,4.5);
      }else if(board===5){
        if(n.isScenic){text="觀光短程";fontSize=14;color="#b8ffe0"}
        else if(n.isOld){text=`舊 ${ns.oldWhiteTower} 號`;fontSize=15;color="#ffcfb8"}
        else if(n.isNew){text=`新 ${ns.newWhiteTower} 號`;fontSize=15;color="#d2ffe4"}
        else{text=`${ns.cities[n.city]} 號`;fontSize=16}
      }else if(board===7){
        const r7Label={westDead:"東短軌",westLoop:"東環形軌",westSpur:"東檢修台"};
        text=r7Label[n.id]||n.label;fontSize=13;color=n.subtype==="latch"?"#ffe694":"#e6f0ff";
      }else{
        /* 第 8 房：完整城名 15px 清晰顯示＋徽章（假站用缺角 crest-fake）＋軌道色條 */
        text=n.label;fontSize=15;color="#fff6e0";
        crest=img(mapCrestKey(s,n.badge,!!n.fake),x-sw/2+2,y-sh/2+2,26,26,4.5);
        const barColor=MAP_COLOR_HEX[n.trackColor]||0x8c96a6;
        s.add.rectangle(x,y+sh/2-5,sw-44,3,barColor,.92).setDepth(4.35);
      }
      const label=s.add.text(board===8?x+8:x,y,text,{
        fontFamily:FLOAT_FONT,fontSize:fontSize+"px",fontStyle:"bold",color,stroke:"#120a1c",strokeThickness:3.5
      }).setOrigin(.5).setDepth(4.4);
      const maxW=board===8?sw-34:sw-20;
      if(label.width>maxW)label.setScale(maxW/label.width,1);
      signObjs[n.id]={n,bg,label,crest};
    }
  }

  /* 地面控制把手（發車桿、道岔把手、轉盤旋柄） */
  const handles={};
  /* 一支桿子管來回（使用者 2027-01-01 嫌鈴跟桿子擠在一起）：車在站裡就發車，車在外面就叫回來；鎖台那支開鎖後改成坐車回西岸 */
  const LEVER_BACK={recall:"叫車回來",returnDockE:"回西岸"};
  const leverAct=(id,st)=>{
    if(PuzzleRails.solved(st))return id;
    if(id==="pull:latchE")return st.eastUnlocked?"returnDockE":id;
    const can=PuzzleRails.actions(st);return !can.includes(id)&&can.includes("recall")?"recall":id;
  };
  /* 「叫回來」「回西岸」要扳哪一支：人在的那一岸、車停的那一段 */
  const leverFor=(a,st)=>a==="returnDockE"?"pull:latchE":a!=="recall"?a
    :board===7?(onStartShore(st)?"launchW":"launchE"):board===4?(st.player==="hub"?"launch1":"launch2"):"launch";
  const throwLever=h=>{if(h?.im)s.tweens.add({targets:h.im,angle:{from:0,to:h.im.flipX?-24:24},duration:160,yoyo:true})};
  const showLevers=st=>{
    for(const [id,h] of Object.entries(handles)){
      if(!h.plate)continue;
      const act=homing?id:leverAct(id,st),text=act==="returnDockE"&&st.player!=="eastLatch"?"鎖已開":LEVER_BACK[act]||h.label;
      if(h.plate.text!==text){h.plate.setText(text);h.im.setFlipX(act!==id)}
    }
  };
  for(const [action,cfg] of Object.entries(layout.controls)){
    const x=cfg.x;
    if(action.startsWith("launch")||action.startsWith("pull:")){
      shade(x,64);const im=stand("m-lever",x,...MAP_SIZE.lever,6.3);
      handles[action]={x,im,label:cfg.label,plate:room.plate(x,GROUND_Y+14,cfg.label)};
    }else if(action.startsWith("flip:")){
      const id=action.slice(5),n=graph.nodes[id],ang=edgeDirAngle(id,activeEdgeOf(n,state));
      shade(x,58);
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

  /* 第 8 房：真實缺口斷橋（層次斷崖、補齊前鎖牆擋變身／二段跳／衝刺，補好加地面 collider 可過橋） */
  let bridgeIm=null,bridgeText=null,bridgeFloorAdded=false;
  if(layout.bridge){
    const {x,y,w,h,from,to,wallX}=layout.bridge;
    if(from&&to)mapChasm(s,from,to);
    const initLv=room.opened("map-8")?3:Math.min(3,state.bridge||0);
    bridgeIm=stand("m-bridge-"+initLv,x,w,h,3.8,y);
    bridgeText=s.add.text(x,y-h-4,initLv>=3?"橋已補好 3/3":`斷橋 ${initLv}/3`,{
      fontFamily:FLOAT_FONT,fontSize:"14px",fontStyle:"bold",color:"#ffe694",stroke:"#0b0d1d",strokeThickness:4,
      backgroundColor:"rgba(10,12,28,.78)",padding:{x:5,y:1}
    }).setOrigin(.5,1).setDepth(4.5);
    if(wallX){
      room.walls.push({x:wallX,half:18,solid:true,gap:true,on:()=>!room.opened("map-8")});
    }
    const ensureBridgeFloor=()=>{
      if(bridgeFloorAdded||!from||!to)return;
      bridgeFloorAdded=true;
      room.addFloor(from,to);
      if(s.groundCollider)s.physics.world.removeCollider(s.groundCollider);
      s.groundCollider=s.physics.add.collider(s.hero,s.grounds,null,()=>s.hero.body.velocity.y>=-20&&s.hero.body.bottom<=GROUND_Y+14,s);
    };
    if(room.opened("map-8"))ensureBridgeFloor();
    room._openBridgeFloor=ensureBridgeFloor;
  }
  const setBridgeLook=lv=>{
    if(!bridgeIm)return;
    const n=Math.min(3,lv|0),k="m-bridge-"+n;
    if(s.textures.exists(k))bridgeIm.setTexture(k).setDisplaySize(layout.bridge.w,layout.bridge.h);
    bridgeText?.setText(n>=3?"橋已補好 3/3":`斷橋 ${n}/3`);
    if(n>=3)room._openBridgeFloor?.();
  };

  /* 礦車（第 7 房載人時疊層：cart → heroRider → cart-front） */
  const cartTex="m-"+layout.cargo;
  const [cw,ch]=MAP_SIZE[layout.cargo];
  const cartSeat=mapCartSeat(board,state,graph),initNode=board===7?(pt(state.cart)?state.cart:"west"):"start";
  const cart=img(cartTex,...pt(initNode),cw,ch,7.2);
  const cartFront=layout.ride?img("m-cart-front",...pt(initNode),...MAP_SIZE["cart-front"],7.6).setVisible(false):null;
  let riderPic=null;
  let stopTag=null;
  const clearStopTag=()=>{if(!stopTag)return;const {lbl,sign}=stopTag;stopTag=null;
    s.tweens.killTweensOf(lbl);lbl.destroy();
    if(sign){s.tweens.killTweensOf(sign);sign.setAlpha(1).clearTint()}};
  /* 到站：站牌自己亮兩下、上面冒出站名，幾秒後都收掉。不畫框，也不留東西在場上（使用者 2027-01-01） */
  const showStopTag=(x,y,text,bad)=>{
    clearStopTag();
    const sign=Object.values(signObjs).find(o=>Math.hypot(o.bg.x-x,o.bg.y-y)<4)?.bg||null;
    const lbl=s.add.text(x,y-layout.signH/2-18,text,{
      fontFamily:FLOAT_FONT,fontSize:"14px",fontStyle:"bold",color:bad?"#ffb3b3":"#b9ffd0",stroke:"#120a1c",strokeThickness:4,
      backgroundColor:"rgba(10,12,28,.85)",padding:{x:6,y:2}
    }).setOrigin(.5,1).setDepth(8.8);
    const mine=stopTag={lbl,sign};
    if(sign){sign.setTint(bad?0xff9a8a:0xb4ffc8);if(!calm())s.tweens.add({targets:sign,alpha:.55,duration:260,yoyo:true,repeat:1})}
    s.tweens.add({targets:lbl,alpha:0,delay:bad?4200:3000,duration:420,onComplete:()=>{if(stopTag===mine)clearStopTag()}});
  };
  /* 車停在這一站時的位置：開進來那段軌道的末端（站牌前面），不是站牌正中間 */
  const seatAt=(nid,eid)=>{
    const e=emap[eid]||Object.values(emap).find(o=>o.to===nid),ep=e&&edgePts(e);
    return ep?.length?ep[e.to===nid?ep.length-1:0]:pt(nid);
  };
  const placeCartAtNode=nid=>{
    const p=seatAt(nid);if(!p)return;
    cart.setPosition(...p).setAngle(0);
    if(cartFront)cartFront.setPosition(p[0],p[1]+10).setAngle(0);
  };
  const syncControls=st=>{
    for(const [id,o] of Object.entries(swMarkers)){
      const ang=edgeDirAngle(id,activeEdgeOf(o.n,st));
      o.arr.setAngle(ang);
      const h=handles["flip:"+id];
      if(h?.chevron)h.chevron.setAngle(ang);
      if(h?.im)h.im.setAngle(Phaser.Math.Clamp(ang*.4,-12,12));
    }
    for(const [id,o] of Object.entries(ttArrows)){
      const ang=edgeDirAngle(id,activeEdgeOf(o.n,st));
      o.arr.setAngle(ang);
      const h=handles["turn:"+id];
      if(h?.chevron)h.chevron.setAngle(ang);
    }
  };
  if(cartSeat.node!=="start"&&pt(cartSeat.node))cart.setPosition(...seatAt(cartSeat.node,cartSeat.edge)); /* 車停在外面時離房再進來：停在當初停下的那一站 */
  updateLit(state);
  syncControls(state);

  /* 把 run.segments 展開成整條折線，雙向軌自動按起訖方向反轉 */
  function pathPolyline(run){
    const pts=[];let len=0;
    const add=p=>{const q=pts[pts.length-1];if(q){const d0=Math.hypot(p[0]-q[0],p[1]-q[1]);if(d0<1)return;len+=d0}pts.push(p)};
    const pNodes=run.path||[];
    for(let i=0;i<(run.segments||[]).length;i++){
      const eid=run.segments[i],e=emap[eid];if(!e)continue;
      let ep=edgePts(e);
      if(pNodes[i]?.node===e.to)ep=ep.slice().reverse();
      for(const p of ep)add(p);
    }
    if(!pts.length)add(pt(initNode));
    return {pts,len};
  }
  const sample=(pts,dist)=>{
    for(let i=1;i<pts.length;i++){
      const x1=pts[i-1][0],y1=pts[i-1][1],x2=pts[i][0],y2=pts[i][1];
      const step=Math.hypot(x2-x1,y2-y1);
      if(dist<=step||i===pts.length-1){
        const k=step?Math.min(1,dist/step):1;
        let deg=Math.atan2(y2-y1,x2-x1)*180/Math.PI;
        if(deg>90)deg-=180;else if(deg<-90)deg+=180;
        const ang=Phaser.Math.Clamp(deg,-26,26);
        return [Phaser.Math.Linear(x1,x2,k),Phaser.Math.Linear(y1,y2,k),ang];
      }
      dist-=step;
    }
    return [pts[0][0],pts[0][1],0];
  };

  /* 除錯／測試唯讀檢核接口：目前發亮的軌段與最後一趟車走的軌段 */
  room.mapState={
    get litSegments(){return Object.entries(edgeDraw).filter(([,o])=>o.lit).map(([id])=>id)},
    lastRunSegments:[]
  };

  /* 主角本尊坐進礦車（露出胸口以上，用站立幀確保不因跑步彎腰沉入車裡）：cart (7.2) → 本尊上半身 (7.4) → cart-front (7.6) */
  function mountRider(sx,sy,flip){
    if(s.heroVisual)s.heroVisual.setVisible(false);
    s.hero.setVisible(false);
    const hv=s.heroVisual,useKey=s.cfg?.sheet&&s.textures.exists(s.cfg.sheet)?s.cfg.sheet:hv?.texture?.key;
    if(useKey&&s.textures.exists(useKey)){
      const fr=s.textures.getFrame(useKey,0)||hv?.frame,fw=fr?.width||1,fh=fr?.height||1;
      riderPic=s.add.image(sx,sy+2,useKey,fr?.name??0).setOrigin(.5,.46).setDepth(7.4);
      riderPic.setScale(136/fh);
      riderPic.setCrop(0,0,fw,Math.round(fh*.46));
      riderPic.setFlipX(flip);
    }
    cartFront?.setPosition(sx,sy+10).setVisible(true);
  }
  /* 把車叫回來、送達後自動回車：礦車沿著剛才的軌道跑回來，不瞬移（使用者 2027-01-01） */
  const trips=[];let homing=null;
  const gap=(p,q)=>Math.hypot(p[0]-q[0],p[1]-q[1]);
  function routeBack(goalId,here=[cart.x,cart.y]){
    const goal=pt(goalId),last=trips.pop();
    if(last&&gap(last[0],goal)<30&&gap(last[last.length-1],here)<layout.signW+40)return [here,...last.slice(0,-1).reverse()];
    /* 車本來就停在外面（重進房間、連搖兩次）：從最近的站沿軌道找路回去 */
    const from=Object.keys(graph.nodes).filter(id=>pt(id)).sort((a,b)=>gap(pt(a),here)-gap(pt(b),here))[0],came={[from]:null},queue=[from];
    while(queue.length&&!(goalId in came)){
      const at=queue.shift();
      for(const e of Object.values(emap)){const to=e.from===at?e.to:e.to===at?e.from:null;if(to&&!(to in came)&&pt(to)){came[to]={at,e};queue.push(to)}}
    }
    if(!(goalId in came))return [here,goal];
    const back=[];
    for(let id=goalId;came[id];id=came[id].at){const {at,e}=came[id],ep=edgePts(e);back.unshift(...(e.from===at?ep:ep.slice().reverse()))}
    return [here,...back];
  }
  /* 這條路還沒走完的部分 */
  function pathRest(pts,at,here){
    let i=1;for(;i<pts.length;i++){const step=gap(pts[i],pts[i-1]);if(at<step)break;at-=step}
    return [here,...pts.slice(i)];
  }
  function stopHome(arrive){
    const h=homing;if(!h)return;homing=null;
    h.wait?.remove?.(false);h.tween?.stop();zoneSfxStop("cart-roll");
    if(arrive){placeCartAtNode(h.goalId);h.done?.()}
  }
  function driveHome(goalId,wait=0,done=null){
    /* 還在回來的路上又叫一次（走錯房間要叫兩次）：從現在的位置接著跑完這一段，再跑下一段，不可以跳到終點 */
    const h=homing,rest=h?pathRest(h.pts,h.at,[cart.x,cart.y]):[];
    if(h){stopHome(false);h.done?.()}
    if(!pt(goalId))return 0;
    const pts=[...rest,...routeBack(goalId,h?pt(h.goalId):undefined)].filter((p,i,a)=>!i||gap(p,a[i-1])>1);
    let len=0;for(let i=1;i<pts.length;i++)len+=gap(pts[i],pts[i-1]);
    if(len<4){placeCartAtNode(goalId);done?.();return 0}
    const ms=Math.min(rest.length?2400:1500,Math.max(420,len/.75)),mine=homing={goalId,done,pts,at:0};
    mine.wait=s.time.delayedCall(wait,()=>{
      if(homing!==mine)return;
      zoneSfxHold("cart-roll");s.fxDust(cart.x,cart.y+14,.5,.4);
      mine.tween=s.tweens.addCounter({from:0,to:len,duration:ms,ease:"Sine.InOut",onUpdate:tw=>{
        const [x,y,ang]=sample(pts,mine.at=tw.getValue());
        cart.setPosition(x,y).setAngle(ang);cartFront?.setPosition(x,y+10).setAngle(ang);
        if(riderPic)riderPic.setPosition(x,y+2).setAngle(ang*.25);
      },onComplete:()=>{if(homing!==mine)return;stopHome(true);zoneSfx("cart-stop");s.fxDust(cart.x,cart.y+12,.6,.4);mine.then?.()}});
    });
    return wait+ms;
  }

  let runningCart=false,fakeMobSpawned=false;
  function play(run,after){
    clearStopTag();stopHome(true);
    /* 確認發車瞬間所有燈線與箭頭與實際狀態同步 */
    if(after){
      /* 用發車前那趟 run.segments 亮著，確保「亮線＝車走的路＝run 的路徑」 */
      const runSet=new Set(run.segments||[]);
      for(const [id,obj] of Object.entries(edgeDraw)){
        const on=runSet.has(id);obj.lit=on;
        for(const p of obj.parts){p.setAlpha(on?1:.88);if(p.type!=="Rectangle"){if(on)p.clearTint();else p.setTint(0xa0aebf)}}
        if(obj.trimG)obj.trimG.setAlpha(on?1:.78);
        obj.glowG.setVisible(on);
      }
      room.mapState.lastRunSegments=[...(run.segments||[])];
    }
    const {pts,len}=pathPolyline(run);
    trips.push(pts);if(trips.length>4)trips.shift();
    const travel=Math.min(2200,Math.max(650,run.durationMs||900));
    runningCart=true;
    const [sx,sy]=pts[0];cart.setPosition(sx,sy).setAngle(0);
    if(layout.ride)mountRider(sx,sy,run.action==="launchW");
    zoneSfxHold("cart-roll");s.fxDust(sx,sy+14,.6,.5);
    const rumble=s.time.addEvent({delay:1130,loop:true,callback:()=>zoneSfxHold("cart-roll")}); /* 音檔 1.2 秒：車還在跑就接下一段 */
    throwLever(handles[run.action]);
    s.tweens.addCounter({from:0,to:len,duration:travel,ease:"Sine.InOut",onUpdate:tw=>{
      const [cx,cy,ang]=sample(pts,tw.getValue());
      cart.setPosition(cx,cy).setAngle(ang);
      if(riderPic)riderPic.setPosition(cx,cy+2).setAngle(ang*.25);
      if(cartFront)cartFront.setPosition(cx,cy+10).setAngle(ang);
    },onComplete:()=>{
      rumble.remove();zoneSfxStop("cart-roll");zoneSfx("cart-stop");s.fxDust(cart.x,cart.y+12,.75,.5);
    }});
    return travel+120;
  }

  function finishRide(after){
    if(!layout.ride)return;
    if(riderPic){riderPic.destroy();riderPic=null}
    cartFront?.setVisible(false);
    cart.setAngle(0);
    s.hero.setVisible(true);
    if(s.heroVisual)s.heroVisual.setVisible(true);
    const landX=after.player==="west"?1435:after.player==="east"?290:after.player==="eastLatch"?680:(onStartShore(after)?1485:290);
    s.hero.x=landX;s.hero.y=GROUND_Y-2;s.hero.body.setVelocity(0,0);
  }

  function done(run,after){
    runningCart=false;
    finishRide(after);
    s.cameras.main.startFollow(s.hero,false,.08,.08);
    MapRosterUI.updateState(after);
    const endId=run.stop&&pt(run.stop)?run.stop:null;
    const ep=endId?pt(endId):[cart.x,cart.y];
    if(board===5&&run.outcome==="observed"){
      mapNote(0);
      showStopTag(ep[0],ep[1],`新號：${run.seenNewNo}`,false);
      room.say0(run.message);
      updateLit(after);
      return;
    }
    if(board===7&&(run.outcome==="crossed"||run.outcome==="returned"||run.outcome==="reach_latch")){
      s.fxSpark(ep[0],ep[1],1.1,0x80f0a6);
      room.say0(run.message);
      updateLit(after);
      return;
    }
    if(run.outcome==="ok"||run.outcome==="step"){
      s.fxSpark(ep[0],ep[1],1.3,0x80f0a6);
      if(board===2||board===3){mapNote(0);mapNote(1);showStopTag(ep[0],ep[1],`送達 ${run.stationNo} 號！`,false);updateLit(after)}
      else if(board===4){
        mapNote(2);
        if(run.outcome==="step"){showStopTag(ep[0],ep[1],`${run.city}中轉`,false);room.say0(run.message);updateLit(after)}
        else if(PuzzleRails.solved(after)){
          /* 解開後車停在最後一站，亮線維持該趟實際路線 */
          const sid=run.stationId&&pt(run.stationId)?run.stationId:endId;
          if(sid){showStopTag(...pt(sid),`送達 ${run.stationNo}！`,false)}
          room.say0(run.message);
        }else{showStopTag(ep[0],ep[1],`送達 ${run.stationNo}！`,false);driveHome("start",500);room.say0(run.message);updateLit(after)}
      }else if(board===5){
        mapNote(0);showStopTag(ep[0],ep[1],`送達 ${run.stationNo} 號！`,false);
        if(after.step<2)driveHome("start",500);
        room.say0(run.message);updateLit(after);
      }else if(board===8){
        mapNote(2);mapNote(3);
        const lv=after.bridge||0;
        if(layout.bridge){
          const blk=img("m-stone-block",ep[0],ep[1],...MAP_SIZE["stone-block"],8.9);
          s.tweens.add({targets:blk,x:layout.bridge.x,y:layout.bridge.y-28,duration:520,ease:"Quad.In",onComplete:()=>{
            blk.destroy();setBridgeLook(lv);zoneSfx("bridge-piece");s.fxShake(240,.0035);s.fxDust(layout.bridge.x,layout.bridge.y-12,1.2,.7);
          }});
        }
        driveHome("start",500);
        room.say0(lv>=3?"最後一車石料送到了！斷橋全部補好，左邊的守衛門開了，過橋吧！":`石料送達真站！斷橋補好第 ${lv}/3 段，請看名冊送下一趟。`);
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
      const mobX=Math.max(layout.bridge.wallX+120,Math.min(layout.width-200,s.hero.x-210));
      s.spawnMobs([[mobX,(after.fakeHits||0)%2?"grimoire":"skeleton"]]);
      fakeMobSpawned=true;
      room.say0(`冒牌站「${run.station?.label||""}」！缺角徽章、鉛灰軌與招牌對不上，跳出小怪了！打完再扳發車桿，把車叫回來。`);
      return;
    }
    showStopTag(ep[0],ep[1],run.stationNo?`停在 ${run.stationNo}`:"已停下",true);
    s.fxSmoke(ep[0],ep[1],.9);
    if(board===2||board===3){
      const where=run.stationNo?`停在 ${run.stationNo} 號`:"停在別的站";
      room.say0(`${where}，不是目標站！點「名冊」核對號碼，再扳發車桿把車叫回來重調。`);
    }else{
      room.say0(run.message||"走錯站了，再扳一次發車桿，把車叫回來。");
    }
  }

  /* 第 7 房解完後可重複雙向搭車，不改已解盤面狀態 */
  if(board===7){
    room.mapFerry=fromShore=>{
      if(runningCart||!room.opened("map-7"))return;
      stopHome(true);
      const toWest=fromShore==="right",sx=toWest?1435:290,ex=toWest?290:1435,sy=244;
      runningCart=true;room.phase="scene";room.halt();
      cart.setPosition(sx,sy).setAngle(0);
      if(s.heroVisual)s.heroVisual.setVisible(false);
      s.hero.setVisible(false);
      const hv=s.heroVisual,useKey=s.cfg?.sheet&&s.textures.exists(s.cfg.sheet)?s.cfg.sheet:hv?.texture?.key;
      if(useKey&&s.textures.exists(useKey)){
        const fr=s.textures.getFrame(useKey,0)||hv?.frame,fw=fr?.width||1,fh=fr?.height||1;
        riderPic=s.add.image(sx,sy+2,useKey,fr?.name??0).setOrigin(.5,.46).setDepth(7.4);
        riderPic.setScale(136/fh);riderPic.setCrop(0,0,fw,Math.round(fh*.46));riderPic.setFlipX(toWest);
      }
      cartFront?.setPosition(sx,sy+10).setVisible(true);
      zoneSfxHold("cart-roll");s.fxDust(sx,sy+14,.6,.5);
      s.tweens.addCounter({from:sx,to:ex,duration:1050,ease:"Sine.InOut",onUpdate:tw=>{
        const cx=tw.getValue();
        cart.setPosition(cx,sy).setAngle(0);
        if(riderPic)riderPic.setPosition(cx,sy+2);
        if(cartFront)cartFront.setPosition(cx,sy+10);
      },onComplete:()=>{
        if(riderPic){riderPic.destroy();riderPic=null}
        cartFront?.setVisible(false);
        s.hero.setVisible(true);if(s.heroVisual)s.heroVisual.setVisible(true);
        s.hero.x=ex;s.hero.y=GROUND_Y-2;s.hero.body.setVelocity(0,0);
        s.cameras.main.startFollow(s.hero,false,.08,.08);
        runningCart=false;room.phase="explore";
        zoneSfxStop("cart-roll");zoneSfx("cart-stop");s.fxDust(ex,sy+12,.75,.5);
        room.say0(toWest?"抵達西岸了。往左通往補橋總站。":"抵達東岸了。往右回礦坑。");
      }});
    };
  }

  /* 掛上名冊按鈕（第 7 房不需名冊；同場景切房 dispose 時清掉） */
  let sawEntryFoe=false,remindedRoster=false;
  if(board!==7)MapRosterUI.attach(room,board,state);
  document.body.classList.add("in-map-board"); /* 矮手機：提示框長的時候不壓最上排站名（style.css） */
  if(typeof room.dispose==="function"){const prevDispose=room.dispose.bind(room);room.dispose=opts=>{MapRosterUI.detach(room);return prevDispose(opts)}}

  return {
    /* 車子還在回來就按了發車：先記著，一到站就出發，不用重按 */
    defer(a,st){
      if(!homing||!a.startsWith("launch"))return false;
      const host=room.puzzle.host;
      /* 車到站時叫車那一下可能還沒收尾：等它收完再出發，不可以默默丟掉 */
      const go=()=>{if(room._disposed)return;if(host.running||room.busy){s.time.delayedCall(80,go);return}if(room.phase!=="scene"&&host.can(a))host.act(a)};
      homing.then=go;
      homing.leverX=handles[leverFor(a,st)]?.x??s.hero.x;
      room.say0("車一到站就出發。");return true;
    },
    /* 鎖台拉過了就不用再拉 */
    missing:(a,st)=>a==="pull:latchE"&&st.eastUnlocked?true:null,
    thingFor:leverFor,leverAct,
    control(action,thing){
      const x=thing.x;
      const atLatch=st=>board===7&&st.player==="eastLatch";
      const why=fn=>st=>PuzzleRails.solved(st)?"這一間已經送達了。":atLatch(st)&&!action.startsWith("pull:")?"車停在回程鎖台，回鎖台扳桿子坐車回來。":fn(st);
      if(action.startsWith("launch"))return {glowAt:[x,B-60],why:why(st=>board===5&&!st.seenNewNo?"貨運線還沒亮燈，先把轉盤對準綠色觀光短程。":board===4&&action==="launch2"?"車還沒開過來，先扳「出發」。":"人和車都不在這一頭。")};
      if(action.startsWith("pull:"))return {glowAt:[x,B-60],why:why(st=>onStartShore(st)?"回程鎖已經開了，你也已經在西岸。":"目前不在鎖台旁。")};
      if(action.startsWith("flip:"))return {glowAt:[x,B-64],why:why(st=>board===4&&st.cart==="start"?"車還沒開過來，先扳「出發」。":board===4&&st.cart==="hub"?"車不在這座城，撥車停的那座城的道岔。":"先扳發車桿把車叫回來，再撥道岔。")};
      return {glowAt:[x,B-50],why:why(()=>"先扳發車桿把車叫回來，再轉轉盤。")};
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
        zoneSfx("turn-table");
        const targetAng=edgeDirAngle(id,activeEdgeOf(n,after));
        if(tt?.arr){s.tweens.killTweensOf(tt.arr);s.tweens.add({targets:tt.arr,angle:targetAng,duration:260,ease:"Back.Out"})}
        if(h?.chevron){s.tweens.killTweensOf(h.chevron);s.tweens.add({targets:h.chevron,angle:targetAng,duration:260,ease:"Back.Out"})}
        if(h?.wheel)s.tweens.add({targets:h.wheel,angle:h.wheel.angle+90,duration:260,ease:"Quad.Out"});
        updateLit(after);
      }else if(action==="pull:latchE"){
        zoneSfx("switch-throw");s.fxSpark(680,B-60,1.2,0x80f0a6);
        room.say0("回程鎖打開了！回西岸月台就能開車返回東岸。");
        updateLit(after);
      }else if(action==="returnDockE"){
        /* 人在鎖台，坐同一台車回去 */
        throwLever(handles["pull:latchE"]);zoneSfx("switch-throw");updateLit(after);mountRider(cart.x,cart.y,true);
        room.cutscene(driveHome("east")+60,()=>{stopHome(true);finishRide(after);room.say0("回到西岸月台了。")});
      }else if(action==="recall"){
        const h=handles[leverFor("recall",before)];
        clearStopTag();throwLever(h);zoneSfx("recall-bell");s.fxRing(h.x,B-60,0xffe27a,1);
        driveHome(board===7?(onStartShore(after)?"west":"east"):after.cart==="hub"?mapHubOf(after):"start");
        updateLit(after);
        room.say0("礦車沿著軌道退回來了。");
      }
    },
    play,done,
    dispose(){stopHome(false);document.body.classList.remove("in-map-board")},
    solved(){
      if(board===8)setBridgeLook(3);
      clearStopTag();
    },
    demo(action,st){
      const h=handles[leverFor(action,st)];if(!h)return;
      const g=s.add.graphics().setDepth(8.9);
      g.lineStyle(4,0xffe694,.95).strokeCircle(h.x,B-56,36);
      s.tweens.add({targets:g,alpha:0,scale:1.25,duration:520,repeat:2,onComplete:()=>g.destroy()});
    },
    /* 車子正在自己滑回來（發車桿用攻擊扳的時候要等它停好） */
    moving:()=>!!homing,
    update(time,dt,host){
      /* 記著的發車：人走開發車桿就取消，免得車到站自己開走 */
      if(homing?.then&&Math.abs(s.hero.x-homing.leverX)>LEVER_LEAVE){homing.then=null;room.say0("走遠了，車到站先不出發。")}
      if(runningCart&&layout.width>1170){
        const cam=s.cameras.main,max=Math.max(0,s.worldW+s.padR-1170);
        cam.stopFollow();
        cam.scrollX+=(Phaser.Math.Clamp(cart.x-585,0,max)-cam.scrollX)*Math.min(1,dt/110);
      }
      /* 第 7 房防變身／二段跳越谷：解完前依盤面所在岸夾位，解完後依主角實際所在岸夾位 */
      if(board===7&&!runningCart&&layout.chasm){
        const rightShore=room.opened("map-7")?s.hero.x>(layout.chasm.from+layout.chasm.to)/2:onStartShore(host.state);
        if(rightShore&&s.hero.x<layout.chasm.to+18){s.hero.x=layout.chasm.to+18;s.hero.body.setVelocityX(Math.max(0,s.hero.body.velocity.x))}
        else if(!rightShore&&s.hero.x>layout.chasm.from-18){s.hero.x=layout.chasm.from-18;s.hero.body.setVelocityX(Math.min(0,s.hero.body.velocity.x))}
        if(s.hero.y>GROUND_Y+45){s.hero.x=rightShore?layout.chasm.to+42:layout.chasm.from-42;s.hero.y=GROUND_Y-10;s.hero.body.setVelocity(0,0)}
      }
      /* 第 8 房防變身／二段跳越斷橋＋掉落回崖邊（讓位給 ZoneRoom.walls，不將主角夾在牆內） */
      if(board===8&&layout.bridge){
        if(!room.opened("map-8")&&s.hero.x<layout.bridge.from-4){s.hero.x=layout.bridge.wallX+44;s.hero.body.updateCenter?.();s.hero.body.setVelocityX(Math.max(0,s.hero.body.velocity.x))}
        if(s.hero.y>GROUND_Y+45){s.hero.x=layout.bridge.to+56;s.hero.y=GROUND_Y-10;s.hero.body.setVelocity(0,0)}
      }
      if(fakeMobSpawned&&!FOES.off){
        const alive=s.mobs.getChildren().filter(m=>m.active&&!m.getData("dead")).length;
        if(alive===0){fakeMobSpawned=false;room.say0("小怪退散了！扳發車桿把車叫回來。")}
      }
      if(board===2&&!remindedRoster&&!room.opened("map-2")&&!MapRosterUI.hasOpened()&&!FOES.off){
        const live=s.mobs.getChildren().filter(m=>m.active&&!m.getData("dead")).length;
        const pend=room.pendingEntryMobs?.length||0;
        if(live>0)sawEntryFoe=true;
        else if(sawEntryFoe&&pend===0&&!room.idlePaused){
          remindedRoster=true;
          room.say0("打退怪物了！站牌只寫號碼，點發亮的「名冊」查白塔城是幾號，再撥道岔發車。");
        }
      }
      if(room.idlePaused)room.idle=0;
      const st=host.state;showLevers(st);
      if(board===8&&bridgeText&&!room.opened("map-8")&&st.bridge!==undefined&&bridgeText.text!==(st.bridge>=3?"橋已補好 3/3":`斷橋 ${st.bridge}/3`))setBridgeLook(st.bridge);
    }
  };
}

/* ===== 專用零件：石門、發車桿、NPC、寶箱、伏擊、廢礦道裝飾 ===== */
function mapDoorPart(room,d){
  const s=room.s,im=s.textures.exists("m-door")
    ?s.add.image(d.x,GROUND_Y+6,"m-door").setOrigin(.5,1).setDisplaySize(96,GROUND_Y+12)
    :s.add.rectangle(d.x,GROUND_Y+6,84,GROUND_Y+12,0x3b4060).setOrigin(.5,1);
  im.setDepth(6.5);
  /* route：解開之後還要做一個能力動作才開（函式回傳動作代號，空字串＝不用） */
  const shut=()=>{const need=room.opened(d.flag)&&d.route?.(zoneWorld(room.zoneId),room);return !room.opened(d.flag)||!!need&&!room.routeDone(need)};
  let open=!shut();if(open)im.setVisible(false);
  room.walls.push({x:d.x,half:40,solid:true,art:im,on:shut});
  const lift=now=>{
    if(open)return;open=true;
    if(now){im.setVisible(false);return}
    zoneSfx("gate-open");s.fxShake(420,.004);
    s.tweens.add({targets:im,y:-12,duration:900,ease:"Quad.InOut",onComplete:()=>{im.setVisible(false);s.fxDust(d.x,GROUND_Y+2,1.5,.7)}});
  };
  return {solved:(flag,now)=>{if(flag===d.flag&&!shut())lift(now)},
    update:()=>{
      if(!shut())lift(false);
      else if(open){open=false;s.tweens.killTweensOf(im);im.setY(GROUND_Y+6).setVisible(true)} /* 重置、能力被收回：門再關上 */
    }};
}
/* 礦坑的高台：第一次往前走要二段跳踩上去；去過後面的房間就不用再做（回頭、舊存檔都不會被擋） */
const LEVER_LEAVE=260,LEVER_SETTLE=400; /* 走開幾像素算取消；車停好後幾毫秒內的攻擊不算 */
const mapBootsNeed=w=>["map-7","map-r3"].some(k=>w.seen.includes(k))?"":"map-boots";

/* 發車桿：現在扳下去是發車還是叫車回來，問 view.leverAct；冒牌站跳出來的小怪還在，先打完 */
function mapLeverPart(room,d){
  const board=room.puzzle,foes=()=>FOES.off?0:room.s.mobs.getChildren().filter(m=>m.active&&!m.getData("dead")).length;
  const part=zoneControlPart(room,{...d,act:st=>board.view.leverAct(d.id,st),
    block:act=>act==="recall"&&board.host.state.room===8&&foes()?"先打倒冒牌站跳出來的小怪，再把車叫回來。":""});
  /* 連打攻擊不可以在車剛停好時又把它發出去：車還在動、或停好不到 0.4 秒，攻擊照常揮，不扳桿（往上照舊） */
  let moved=-1e9;
  const moving=()=>board.host.running||board.view.moving?.(),update=part.update;
  part.attackHold=()=>{if(moving())moved=room.s.time.now;return room.s.time.now-moved<LEVER_SETTLE};
  part.update=(...a)=>{if(moving())moved=room.s.time.now;update?.(...a)};
  return part;
}
/* 第 7 房解完後，兩岸發車桿可重複載人往返，不改已解狀態 */
function mapFerryPart(room,d){
  const base=mapLeverPart(room,d);
  const rightShore=()=>room.s.hero.x>(MAP_LAYOUTS[7].chasm.from+MAP_LAYOUTS[7].chasm.to)/2;
  return {
    r:base.r,glowAt:base.glowAt,attackHold:base.attackHold,
    mark:()=>room.opened("map-7")?"seen":base.mark(), /* 解開以後的往返工具不亮金 */
    use:()=>{
      if(!room.opened("map-7")){base.use();return}
      const right=rightShore();
      if(d.id==="launchW"&&right)room.mapFerry?.("right");
      else if(d.id==="launchE"&&!right)room.mapFerry?.("left");
      else room.say0("礦車在對岸，走近這一側的發車桿吧。");
    },
    update:base.update
  };
}
/* 往水晶礦道的捷徑開通了沒（主幹東翼那一邊也讀這裡；舊存檔的 trunk 旗標照認） */
const mapShortcutOpen=()=>{const w=Castle.world().zones["pro-03"];return !!(w?.short?.includes("trunk")||w?.solved?.includes("trunk"))}; /* 只讀不建（主幹也會問） */

/* 捷徑礦車：掛在升降籠的位置上（籠子的圖換成礦車），站上去就走。op＝這一房的開口代號；
   away＝主幹那一頭：沒打通時車還在地圖室，這邊只有鐵軌 */
function mapCartPart(room,d){
  const s=room.s,x=d.x,has=k=>s.textures.exists(k);
  if(has("m-rail"))s.add.tileSprite(x,GROUND_Y-2,150,16,"m-rail").setTileScale(16/48).setDepth(3.2);
  const plate=d.label?room.plate(x,GROUND_Y-86,d.label):null;
  let C=null,car=null,front=null,ropes=null;
  const sync=()=>{
    if(!C||!car?.active)return;
    const riding=room.passage?.riding?.C===C,shut=!!Passage.why(room,C.H.op);
    car.setVisible(!(d.away&&shut)).setTint(shut?0x8892aa:0xffffff);
    front?.setPosition(C.box.x,C.box.y-4).setVisible(riding);
    ropes.setVisible(riding);
  };
  const mount=()=>{
    if(C)return;C=room.passage?.holes.find(h=>h.op.id===d.op)?.cage;if(!C)return;
    C.box.removeAll(true); /* 換掉籠子的圖 */
    ropes=s.add.graphics();ropes.lineStyle(3,0x2a2e48,.95).lineBetween(-26,-44,-26,-640).lineBetween(26,-44,26,-640);
    car=s.add.image(0,2,has("m-cart-stone")?"m-cart-stone":"m-cart").setOrigin(.5,1).setDisplaySize(92,68);
    C.box.add([ropes,car]);
    if(has("m-cart-front"))front=s.add.image(x,GROUND_Y,"m-cart-front").setOrigin(.5,1).setDisplaySize(90,39).setDepth((s.heroVisual?.depth??s.hero.depth)+.05).setVisible(false);
    s.events.on("postupdate",sync); /* 換房捲動時世界暫停，車身靠這裡跟著籠子走 */
    sync();
  };
  return {arrive:mount,update:()=>{mount();if(plate)plate.setAlpha(1)},dispose:()=>s.events.off("postupdate",sync)};
}

function mapChestPart(room,d){
  const s=room.s,open=()=>zoneWorld(room.zoneId).chests.includes(d.id),base=d.base??GROUND_Y;
  const im=s.add.image(d.x,base+4,open()?"m-chest-open":"m-chest-shut").setOrigin(.5,1).setDisplaySize(72,62).setDepth(6.4);
  return {
    r:56,
    mark:()=>open()?"seen":"new",
    use:()=>{
      if(open()){room.say0("寶箱已經空了。");return}
      zoneWorld(room.zoneId).chests.push(d.id);
      if(s.textures.exists("m-chest-open"))im.setTexture("m-chest-open").setDisplaySize(72,62);
      zoneSfx("chest-open");playCue("loot-get");s.fxRing(d.x,base-36,0xffd98a,1.5);s.fxPillar(d.x,.8);
      s.heal(Math.round(s.maxhp*.3),false);grantMoonShards(1,"寶箱",false);save(true);
      s.floatText(d.x,base-90,"月光碎片 +1","#ffe694",22,false,"rgba(10,12,28,.88)");s.drawHud();
    }
  };
}

function mapNpcPart(room,d){
  const s=room.s,base=d.base??GROUND_Y;
  s.add.ellipse(d.x,base+4,72,12,0x000000,.42).setDepth(3);
  const im=s.textures.exists("m-npc")?s.add.image(d.x,base+4,"m-npc").setOrigin(.5,1).setDepth(8.2):null;
  if(im)im.setScale(164/im.height);
  room.plate(d.x,base-178,d.label||"老製圖師");
  let idx=0;
  return {
    r:68,
    mark:()=>idx?"seen":"new",
    use:()=>{const lines=d.lines||["沿路往右走，先學會查名冊。"];room.say0(lines[idx%lines.length]);idx++;playCue("npc-talk")},
    update:()=>{if(im)im.setFlipX(s.hero.x>d.x)}
  };
}

/* 前廳斷橋。上層是棧道（走主線）、下層是斷橋（通守衛）：擋人的牆只擋腳在棧道以下的人 */
function mapTeaserBridgePart(room,d){
  const s=room.s,base=d.base??GROUND_Y,repaired=()=>room.opened("map-8"),walk=d.walk,below=()=>s.hero.body.bottom>walk+1;
  mapChasm(s,d.from||560,d.to||850);
  s.add.image(d.x,base+18,repaired()?"m-bridge-3":"m-bridge-0").setOrigin(.5,1).setDisplaySize(320,68).setDepth(3.6);
  room.plate(d.x,base-64,repaired()?"橋已補好・可過橋進守衛房":"斷橋・需運石料補齊");
  const guardSeal=room.plate(980,GROUND_Y-204,"守衛房（未開）").setVisible(!repaired());
  const wallX=(d.from||560)-14;
  /* 棧道下的整條石樑、右端撐住棧道的石柱（下層走到柱子就停，碰不到棧道那一層的出口） */
  const stone=(x,y,w,h,tint,depth)=>s.textures.exists("raw-floor")
    ?s.add.tileSprite(x,y,w,h,"raw-floor").setTileScale(.34,.34).setTint(tint).setDepth(depth)
    :s.add.rectangle(x,y,w,h,0x3a3f55,1).setDepth(depth);
  stone((d.walkFrom+room.data.width)/2,walk+22,room.data.width-d.walkFrom,16,0x8d97b6,2.9);
  const pillar=stone(d.pillar,(walk+base)/2+12,40,base-walk-24,0xaab4d0,3.2);
  /* 沒補橋：缺口前一道從石樑垂到地面的鐵柵 */
  const fence=s.add.graphics().setDepth(6.6);
  fence.fillStyle(0x3a3f55,1).fillRect(wallX-20,walk+30,40,10).fillRect(wallX-20,base-60,40,8);
  for(let x=wallX-14;x<=wallX+14;x+=14){
    fence.fillStyle(0x2a2e48,1).fillRect(x-3,walk+30,6,base-walk-30);
    fence.fillStyle(0x8d94b8,.9).fillRect(x-3,walk+30,2,base-walk-30);
  }
  fence.setVisible(!repaired());
  room.walls.push({x:wallX,half:18,solid:true,art:{o:fence,top:walk+30,bottom:base},shake:()=>Barrier.shake(s,fence),on:()=>!repaired()&&below()},
    {x:d.pillar,half:20,solid:true,art:pillar,on:below});
  if(repaired()){
    room.addFloor(d.from||560,d.to||850);
    if(s.groundCollider)s.physics.world.removeCollider(s.groundCollider);
    s.groundCollider=s.physics.add.collider(s.hero,s.grounds,null,()=>s.hero.body.velocity.y>=-20&&s.hero.body.bottom<=GROUND_Y+14,s);
  }
  const putBack=x=>{s.hero.x=x;s.hero.body.updateCenter?.();room.lastX=x};
  return {
    solved:flag=>{if(flag==="map-8"){guardSeal.setVisible(false);fence.setVisible(false)}},
    update:()=>{
      guardSeal.setVisible(!repaired());fence.setVisible(!repaired());
      if(!repaired()&&below()&&s.hero.x>(d.from||560)+4){putBack(wallX-44);s.hero.body.setVelocityX(Math.min(0,s.hero.body.velocity.x))}
      if(s.hero.y>GROUND_Y+45){putBack((d.from||560)-46);s.hero.y=GROUND_Y-10;s.hero.body.setVelocity(0,0)}
    }
  };
}
function mapMineDecorPart(room){
  const s=room.s,B=GROUND_Y+4;
  if(s.textures.exists("m-crate")){
    s.add.image(190,B,"m-crate").setOrigin(.5,1).setDisplaySize(58,52).setDepth(3.4);
    s.add.image(244,B,"m-crate").setOrigin(.5,1).setDisplaySize(44,40).setDepth(3.3);
    s.add.image(965,B,"m-crate").setOrigin(.5,1).setDisplaySize(56,50).setDepth(3.4);
  }
  if(s.textures.exists("m-candle")){
    for(const cx of [140,700,860,1030]){
      const c=s.add.image(cx,B,"m-candle").setOrigin(.5,1).setScale(.3).setDepth(3.5);
      s.add.image(cx,B-c.displayHeight+4,"dress-glow").setBlendMode(Phaser.BlendModes.ADD).setTint(0xffb454).setScale(1.1).setAlpha(.55).setDepth(3.6);
    }
  }
  if(s.textures.exists("m-rail-dead"))s.add.tileSprite(370,B-6,200,16,"m-rail-dead").setTileScale(16/48).setDepth(3.2); /* 讓出 x485～635 往下的坑口 */
  if(s.textures.exists("m-cart"))s.add.image(370,B-30,"m-cart").setDisplaySize(74,56).setDepth(3.5);
  /* 右側裂牆：沿用 release-v84 的 crack-wall.webp */
  const wx=1122;
  const face=s.textures.exists("m-crack-wall")
    ?s.add.image(wx,B+4,"m-crack-wall").setOrigin(.5,1).setDisplaySize(102,204)
    :s.add.rectangle(wx,B+4,84,204,0x3b4060).setOrigin(.5,1);
  face.setDepth(5.8);
  /* 看得到的裂牆就擋在這裡，不讓人穿過圖、走到房邊才被看不見的東西擋住 */
  const above=EdgeWall.build(s,wx+26,true,0,B-190).setDepth(5.7); /* v95 裂牆上面也砌滿：站在高處石台往右，以前是被空氣擋住 */
  room.walls.push({x:wx,half:26,solid:true,art:[face,above],msg:()=>"裂牆擋著。變成狼才撞得過去。",on:()=>s.form!=="狼"&&s.hero.x<wx});
  room.plate(wx-18,B-210,"裂牆・狼撞開");
  return {};
}

function mapAmbushPart(room,d){
  const s=room.s;let triggered=false;
  return {
    r:0,
    update:()=>{
      if(triggered||room.done(d.flag)||s.hero.x<=(d.triggerX||380))return;
      triggered=true;
      if(FOES.off){room.solve(d.flag);return}
      room.lockAmbush({flag:d.flag,mobs:d.mobs||[[640,"grimoire"],[820,"skeleton"]],say:"礦坑裡的飛書和骷髏湧出來了！打退牠們，路就會開。",clearText:"怪物打退了，路開了。"});
    }
  };
}

/* ===== 房間建構 ===== */
function mapRailRoom(board,bg,doorX,text,extraDoors=[]){
  const data=PuzzleRails.ROOM_DEFS[board],layout=MAP_LAYOUTS[board],key="map-"+board;
  const ctlType=id=>board===7&&id.startsWith("launch")?"map-ferry":/^(launch|pull:)/.test(id)?"map-lever":"ctl";
  const things=[
    {type:"puzzle",id:"next",logic:()=>MapRailsAdapter,board,flag:key,view:mapRailView,flags:mapRoomFlags(board)},
    ...Object.entries(layout.controls).map(([id,cfg])=>({type:ctlType(id),id,x:cfg.x,r:54})),
    ...extraDoors,
    {type:"map-door",id:"exit",x:doorX,flag:key}
  ];
  const gaps=layout.chasm?[layout.chasm]:layout.bridge?.from?[{from:layout.bridge.from,to:layout.bridge.to}]:[];
  return {name:data.name,width:layout.width,safe:true,bg,ledge:"wood",gaps,platforms:[],solve:key,hintBy:"老製圖師",
    clueText:board===8?()=>"斷橋 "+(zoneWorld("pro-03").puzzle?.["map-8"]?.br||0)+"/3":undefined,
    doneGoal:board===8?"目標：往左過橋進守衛房":board===7?"目標：往左進補橋總站":board===5?"目標：往右跳下礦車井":board===4?"目標：往右進換號":board===3?"目標：往右進兩段路":"目標：往右進轉盤間",things,...text};
}

/* ===== 註冊地圖室分區 ===== */
if(typeof Castle!=="undefined"&&typeof PuzzleRails!=="undefined"&&typeof ZONES!=="undefined"&&typeof zoneControlPart==="function"&&typeof guardData==="function"){
  Castle.registerPart("map-door",mapDoorPart);
  Castle.registerPart("map-lever",mapLeverPart);
  Castle.registerPart("map-ferry",mapFerryPart);
  Castle.registerPart("map-cart",mapCartPart);
  Castle.registerPart("map-chest",mapChestPart);
  Castle.registerPart("map-npc",mapNpcPart);
  Castle.registerPart("map-bridge-teaser",mapTeaserBridgePart);
  Castle.registerPart("map-mine-decor",mapMineDecorPart);
  Castle.registerPart("map-ambush",mapAmbushPart);
  Object.assign(ZONES.rooms,{
    "map-1":{name:"製圖前廳",width:1170,safe:true,entry:"to-trunk",bg:"m-bg-map-room",ledge:"wood",gaps:[{from:560,to:850}],platforms:[],hints:[],
      alias:{"to-map1":"to-map2"}, /* v93 名冊閣的門改成上層棧道走過去 */
      steps:[{x1:360,x2:520,top:GROUND_Y-115,mat:"brass"},{x1:500,x2:1170,top:GROUND_Y-235,mat:"brass"}], /* 石階＋棧道：走主線；下層斷橋通守衛 */
      goal:textTable(
        [()=>S.lit.includes("pro-03"),"目標：地圖室已點亮，可自由探索或回主幹"],
        [()=>zoneWorld("pro-03").solved.includes("map-8"),"目標：走下層過橋進守衛房"],
        "目標：踩石階上棧道，往右走"),
      intro:textTable(
        [()=>S.lit.includes("pro-03"),"航線已經恢復，下層過橋或回主幹都可以。"],
        [()=>zoneWorld("pro-03").solved.includes("map-8"),"斷橋已經補好了，走下層過橋進守衛房吧！"],
        "這裡是地圖室前廳，踩石階上棧道，就能往裡面走。"),
      things:[
        {type:"map-npc",id:"npc",x:240,label:"老製圖師",lines:["踩石階上棧道，往右走就是名冊閣。站牌只寫號碼、不寫城名，進房後點畫面上的「名冊」就能查各城是幾號！","下面那座斷橋通往守衛房，學會查名冊、一路運石到總站補好三段石料，就能走過去。"]},
        {type:"map-chest",id:"map-c1",x:355},
        {type:"map-bridge-teaser",id:"teaser",x:705,from:560,to:850,walk:GROUND_Y-235,walkFrom:500,pillar:1150,label:"斷橋・需運石料補齊"},
        {type:"door",id:"to-guard",x:980,to:"map-9",at:"back",need:"map-8",label:"守衛房"}
      ]},
    "map-2":mapRailRoom(2,"m-bg-map-room",1136,{
      earlyFight:true,mobs:[[585,"skeleton"],[755,"grimoire"]],
      afterMobs:{mobs:[[770,"skeleton"],[900,"grimoire"]],range:[300,940]},
      goal:"目標：把貨送到白塔城",
      intro:textTable(
        [()=>MapRosterUI.hasOpened(),"站牌只寫號碼，點「名冊」核對白塔城是幾號，再撥道岔發車。"],
        "站牌只寫號碼！點發亮的「名冊」查白塔城是幾號，再撥道岔發車。"),
      doneText:"白塔城收到貨了！右邊的門開了。",
      hints:[
        {at:18,text:"不知道白塔城是幾號？點發亮的「名冊」（城名號碼對照表）查一下。",now:()=>MapRosterUI.hasOpened()?"不知道白塔城是幾號？點「名冊」（城名號碼對照表）核對一下。":"不知道白塔城是幾號？點發亮的「名冊」（城名號碼對照表）查一下。"},
        {at:50,text:"查好白塔城的號碼後，撥動道岔讓亮起來的軌道連到那個號碼站，再拉發車桿。",glow:"next"},
        {at:90,text:"看好了，先按發亮的這一樣。",glow:"next",demo:"next"}]}),
    "map-3":mapRailRoom(3,"m-bg-map-room",1136,{
      goal:"目標：把貨送到金獅港",
      intro:"站牌只寫號碼，先點「名冊」查金獅港是幾號，再轉動中間的大轉盤。",
      doneText:"金獅港收到貨了！右邊的門開了。",
      hints:[
        {at:25,text:"點「名冊」查金獅港是幾號，再留意進站軌連到轉盤哪一邊。"},
        {at:80,text:"轉動轉盤，讓金色亮線指到目標站牌。",glow:"next"},
        {at:120,text:"看好了，下一步按這裡。",glow:"next",demo:"next"}]}),
    "map-4":mapRailRoom(4,"m-bg-map-room",1700,{
      afterMobs:{mobs:[[1180,"skeleton"],[1360,"grimoire"]],range:[300,1500]},
      goal:textTable(
        [()=>(zoneWorld("pro-03").puzzle?.["map-4"]?.oi||0)>=2,"目標：往右進下一間"],
        ()=>{const i=zoneWorld("pro-03").puzzle?.["map-4"]?.oi||0,o=PuzzleRails.R4_ORDERS[Math.min(i,1)];return "目標：送往 "+o.city+"・"+o.room+"（"+i+"/2）"}),
      intro:"軌道分成了兩段，先看看名冊怎麼寫。",
      doneText:"兩趟都送達了！右邊通往換號的門開了。",
      hints:[
        {at:45,text:"點「名冊」留意城號與房碼有什麼對應。"},
        {at:90,text:"走錯了就再扳一次桿子，把車叫回來重來。",glow:"next"},
        {at:135,text:"看好了，下一步按這裡。",glow:"next",demo:"next"}]}),
    "map-5":mapRailRoom(5,"m-bg-map-room",1820,{
      goal:textTable(
        [()=>!zoneWorld("pro-03").puzzle?.["map-5"]?.sn,"目標：弄清楚新漆的號碼"],
        [()=>zoneWorld("pro-03").puzzle?.["map-5"].st>=2,"目標：往右跳下礦車井"],
        ()=>"目標：完成兩趟貨運（"+(zoneWorld("pro-03").puzzle?.["map-5"].st||0)+"/2）"),
      intro:"舊名冊有污漬，好像有條短程線可以去看看。",
      doneText:"兩趟貨運都送達了！右邊地板的礦車井打開了。",
      hints:[
        {at:45,text:"轉盤旁亮著鎖頭代表貨運未開，留意觀光線通往哪裡。"},
        {at:90,text:"看過新漆號碼後，舊號會劃掉，照新號碼送貨。",glow:"next"},
        {at:135,text:"看好了，下一步按這裡。",glow:"next",demo:"next"}]}),
    "map-6":{name:"礦坑",width:1170,pier:true,safe:true,noReset:true,bg:"m-bg-mine",ledge:"wood",gaps:[],
      /* v95 二段跳在這裡拿到（一定比分揀室的蝠早）：左邊高台單跳上不去，踩上去石門才開 */
      platforms:[{x1:150,x2:330,top:275},{x1:740,x2:900,top:GROUND_Y-110}],solve:"map-ambush",hints:[],
      abilityPickup:{key:"airJump",x:690,ready:room=>room.opened("map-ambush"),
        riseText:"礦坑中間的石座升起來了！",hint:"石座的紋樣暗著。跳起來以後再跳一次，踩上左邊的高台。"},
      abilityRoute:{id:"map-boots",key:"airJump",kind:"doubleJump",fromX:330,toX:150,top:275,markX:240,safeBefore:430,safeAfter:430,refill:false,
        reason:"石門連著左邊的高台，要二段跳踩上去才會開。",where:"石座在房間中間，打退怪物就升起來。",doneText:"高台沉了一下，石門和坑口的鐵柵都開了！"},
      steps:[{x1:880,x2:1060,top:GROUND_Y-215,mat:"iron"},{x1:920,x2:1100,top:GROUND_Y-325,mat:"iron"}], /* v93 接右邊石台，跳回礦車井 */
      goal:"目標：打退礦坑裡的怪物",intro:"礦坑裡有動靜，小心周圍！",
      doneGoal:textTable(
        [(w,room)=>!mapBootsNeed(w,room)||room.routeDone("map-boots"),"目標：往左走，或跳下缺口到豎坑"],
        [(w,room)=>abilityUsable("airJump"),"目標：二段跳上左邊的高台"],
        (w,room)=>room.pickupGoal()),
      doneText:"伏擊清空了！左邊高台上有個月亮記號。",
      things:[
        {type:"map-mine-decor",id:"decor",x:585},
        {type:"map-ambush",id:"ambush",x:420,flag:"map-ambush",triggerX:300,mobs:[[620,"grimoire"],[810,"skeleton"]]},
        {type:"map-door",id:"exit",x:46,flag:"map-ambush",route:mapBootsNeed}
      ]},
    "map-7":{...mapRailRoom(7,"m-bg-mine",44,{
      goal:textTable(
        [()=>!zoneWorld("pro-03").puzzle?.["map-7"]?.u,"目標：到對岸看看鎖台"],
        "目標：返回東岸"),
      intro:"深谷走不過去，看看礦車能通到哪裡。",
      doneText:"雙向通車了！左邊的門開了。",
      hints:[
        {at:45,text:"東岸和西岸各有轉盤與道岔，留意亮線通到哪裡。"},
        {at:90,text:"到對岸開鎖後，從月台開車返回東岸。",glow:"next"},
        {at:135,text:"看好了，下一步按這裡。",glow:"next",demo:"next"}]}),entry:"to-map6"},
    "map-8":{...mapRailRoom(8,"m-bg-station",45,{
      goal:textTable(
        [()=>(zoneWorld("pro-03").puzzle?.["map-8"]?.br||0)>=3,"目標：往左過橋進守衛房"],
        ()=>{const b=zoneWorld("pro-03").puzzle?.["map-8"]?.br||0,o=PuzzleRails.R8_ORDERS[Math.min(b,2)];return "目標：送三趟石料補橋（"+b+"/3）下一站："+o.city}),
      intro:"總站的招牌好像不太對勁，仔細核對名冊。",
      doneText:"斷橋補好了！左邊的守衛門開了，過橋吧！",
      hints:[
        {at:45,text:"注意站牌上的徽章、軌道顏色與名字是不是都對得上名冊。"},
        {at:90,text:"亮起來的機關可以先動。",glow:"next"},
        {at:135,text:"看好了，下一步按這裡。",glow:"next",demo:"next"}]},
      [{type:"door",id:"to-guard",x:52,to:"map-9",at:"back",need:"map-8",label:"守衛房"}]),entry:"to-map7",foes:["skeleton","grimoire"]}, /* 送到冒牌站會跳出來 */
    "map-9":{name:"守衛房",width:1170,arena:true,bg:"m-bg-map-room",ledge:"wood",gaps:[],
      platforms:[{x1:220,x2:380,top:GROUND_Y-120},{x1:790,x2:950,top:GROUND_Y-120}], /* v92 浮台降到 120：裸裝單跳穩穩上得去 */
      questData:mapGuardData,make:scene=>new GuardRoom(scene,mapGuardData(),"map-9"),
      things:[{type:"door",id:"back",x:1080}]},
    "map-10":{name:"廢礦道",width:1170,safe:true,bg:"m-bg-mine",ledge:"wood",gaps:[],platforms:[{x1:520,x2:760,top:GROUND_Y-115}],hints:[],
      goal:"目標：探索廢礦道",intro:"穿過裂牆進到廢礦道了，看看裡面藏了什麼。",
      things:[
        {type:"map-chest",id:"map-c2",x:640,base:GROUND_Y-115},
        {type:"map-chest",id:"map-c3",x:900}
      ]}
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
    start:"map-1",fallback:"trunk-hall",bgm:"atlas",
    chests:["map-c1","map-c2","map-c3"],
    shorts:["trunk"],
    solved:["map-2","map-3","map-4","map-5","map-ambush","map-7","map-8","trunk"],
    textures:MAP_TEX,
    rooms:Object.fromEntries(Object.entries(rooms).map(([key,[name,g,extra]])=>[key,cell(name,g,{...extra,key})])),
    openings:{
      "map-1":[edge("to-trunk","left","trunk-east","to-map1"),edge("to-map2","right","map-2","to-map1",{y:GROUND_Y-235,land:[1080,GROUND_Y-235]}),
        edge("to-guard","down","map-9","to-map1",{kind:"door",need:"map-8"})],
      "map-2":[edge("to-map1","left","map-1","to-map2",{y:GROUND_Y}),edge("to-map3","right","map-3","to-map2",{need:"map-2"})],
      "map-3":[edge("to-map2","left","map-2","to-map3"),edge("to-map4","right","map-4","to-map3",{need:"map-3"})],
      "map-4":[edge("to-map3","left","map-3","to-map4"),edge("to-map5","right","map-5","to-map4",{need:"map-4"})],
      "map-5":[edge("to-map4","left","map-4","to-map5"),edge("to-map6","down","map-6","to-map5",{pass:"hole",x:1740,land:[1560,GROUND_Y],need:"map-5",needMsg:"兩趟貨運送到了，礦車井的鐵柵才會打開。"})],
      "map-6":[edge("to-map5","up","map-5","to-map6",{pass:"hole",x:1000,land:[1000,GROUND_Y]}),edge("to-map7","left","map-7","to-map6",{need:"map-ambush",needRoute:mapBootsNeed,toX:1420}),
        edge("to-secret","right","map-10","to-map6",{ability:"wolf"})],
      "map-7":[edge("to-map6","right","map-6","to-map7",{toX:100}),edge("to-map8","left","map-8","to-map7",{need:"map-7",toX:1810})],
      "map-8":[edge("to-map7","right","map-7","to-map8",{toX:300}),edge("to-guard","left","map-9","to-map8",{kind:"door",need:"map-8",toX:980})],
      "map-9":[edge("to-map8","right","map-8","to-guard",{toX:480}),edge("to-map1","up","map-1","to-guard",{kind:"door"})],
      "map-10":[edge("to-map6","left","map-6","to-secret")]
    },
    extra:{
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
  return guardData("pro-03",{platforms:ZONES.rooms["map-9"].platforms,exit:1080,startX:980,
    talk:{exit:"回地圖室",tipAsk:"走近失序的地圖冊，頭上出現符號就按上。",tipPass:"考驗已通過：走近地圖冊按上，直接開戰。",
      tipWon:"航線恢復了。",retry:"再想一想",goalAsk:"目標：接受地圖冊的考驗",goalFight:"目標：馴服失序的地圖冊"},
    guard:{bg:"m-bg-map-room",exit:["map-1","to-guard"],after:["回地圖室看看","map-1","to-guard"],notes:MAP_NOTES}});
}
