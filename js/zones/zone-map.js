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
        #mapRosterBtn{top:calc(67px + env(safe-area-inset-top,0px));left:auto;right:calc(66px + env(safe-area-inset-right,0px));height:22px;min-height:0;min-width:0;margin:0;padding:0 12px;font-size:11px;border-radius:999px;line-height:1}
        #mapRosterBtn:is([data-board="4"],[data-board="5"]){right:auto;left:calc(8px + env(safe-area-inset-left,0px));top:calc(60px + env(safe-area-inset-top,0px))} /* 第 4、5 房右上那格是站牌，放左邊 */
        #mapRosterBtn::before{top:-2px;bottom:-22px;left:-8px;right:-4px}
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
    btn.hidden=false;btn.dataset.board=board;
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
