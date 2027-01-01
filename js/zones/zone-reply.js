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
